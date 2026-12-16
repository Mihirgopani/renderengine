# Laravel Integration Guide: Reel Render Engine

This document provides complete instructions, architecture, and production-ready PHP code to integrate the **Reel Render Engine** with any **Laravel** (v10 / v11 / v12) project.

---

## 1. Architecture Overview

```
+-------------------------------------------------------------+
|                     Laravel Application                     |
|                                                             |
|  1. Construct Scene JSON (or receive from Claude / AI)     |
|  2. Store assets on public S3 / Storage (HTTPS URL)         |
|  3. Call ReelRenderService::submitJob($spec)                |
|  4. Receive 202 Accepted { "jobId": "..." }                 |
|  5. Handle Webhook (POST /api/webhooks/reel-render)         |
|     - Verify HMAC-SHA256 signature                          |
|     - Download / record final MP4 video & poster            |
+-------------------------------------------------------------+
                              |
                     HTTPS REST API / Webhooks
                              |
+-------------------------------------------------------------+
|                     Reel Render Engine                      |
|                                                             |
|  - Fastify HTTP API (Port 8085 / 8080)                     |
|  - BullMQ / In-Memory Concurrent Queue                     |
|  - Remotion Chromium Renderer (Puppeteer)                   |
|  - Deterministic 1080x1920 MP4 Output                      |
+-------------------------------------------------------------+
```

---

## 2. Laravel Environment Configuration

Add the engine connection parameters to your `.env` file:

```env
# Reel Render Engine Configuration
REEL_ENGINE_URL=http://127.0.0.1:8085
REEL_ENGINE_API_KEY=test-key-123
REEL_ENGINE_WEBHOOK_SECRET=default-webhook-secret-change-me
```

Add the configuration block to `config/services.php`:

```php
<?php

return [
    // ... existing services (mailgun, ses, etc.)

    'reel_engine' => [
        'url' => env('REEL_ENGINE_URL', 'http://127.0.0.1:8085'),
        'api_key' => env('REEL_ENGINE_API_KEY'),
        'webhook_secret' => env('REEL_ENGINE_WEBHOOK_SECRET'),
        'timeout' => env('REEL_ENGINE_TIMEOUT', 30),
    ],
];
```

---

## 3. Laravel Service Client (`App\Services\ReelRenderService`)

Create `app/Services/ReelRenderService.php`:

```php
<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Http\Client\Response;
use Illuminate\Http\Client\RequestException;
use RuntimeException;

class ReelRenderService
{
    protected string $baseUrl;
    protected string $apiKey;
    protected string $webhookSecret;
    protected int $timeout;

    public function __construct()
    {
        $this->baseUrl = rtrim(config('services.reel_engine.url'), '/');
        $this->apiKey = config('services.reel_engine.api_key');
        $this->webhookSecret = config('services.reel_engine.webhook_secret');
        $this->timeout = config('services.reel_engine.timeout', 30);
    }

    /**
     * Submit a scene-graph JSON to render an MP4 reel.
     *
     * @param array $spec The scene-graph JSON specification
     * @return array { jobId: string, status: string, warnings: array }
     * @throws RuntimeException If validation fails (HTTP 422) or network error
     */
    public function submitJob(array $spec): array
    {
        // Automatically inject Laravel callback webhook URL if not specified
        if (empty($spec['callbackUrl']) && route_has('webhooks.reel-render')) {
            $spec['callbackUrl'] = route('webhooks.reel-render');
        }

        $response = Http::withHeaders($this->getHeaders())
            ->timeout($this->timeout)
            ->post("{$this->baseUrl}/v1/jobs", $spec);

        if ($response->status() === 422) {
            $body = $response->json();
            $errors = $body['error']['details'] ?? [];
            $formatted = json_encode($errors, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
            throw new RuntimeException("Reel specification validation failed:\n{$formatted}");
        }

        if (!$response->successful()) {
            throw new RuntimeException("Reel engine request failed [{$response->status()}]: {$response->body()}");
        }

        return $response->json();
    }

    /**
     * Query status and output results of a submitted job.
     *
     * @param string $jobId
     * @return array { id, status, progress, warnings, result?: { videoUrl, posterUrl, durationSeconds, sizeBytes }, error? }
     */
    public function getJobStatus(string $jobId): array
    {
        $response = Http::withHeaders($this->getHeaders())
            ->timeout(10)
            ->get("{$this->baseUrl}/v1/jobs/{$jobId}");

        if ($response->status() === 404) {
            throw new RuntimeException("Render job '{$jobId}' was not found.");
        }

        return $response->json();
    }

    /**
     * List recent jobs and queue statistics.
     *
     * @param string|null $status Optional filter: queued | downloading | rendering | done | failed
     * @param int $limit
     * @param int $offset
     * @return array { stats: { queued, active, done, failed, concurrencyLimit }, jobs: array }
     */
    public function listJobs(?string $status = null, int $limit = 20, int $offset = 0): array
    {
        $params = array_filter([
            'status' => $status,
            'limit' => $limit,
            'offset' => $offset,
        ]);

        $response = Http::withHeaders($this->getHeaders())
            ->timeout(10)
            ->get("{$this->baseUrl}/v1/jobs", $params);

        return $response->json();
    }

    /**
     * Cancel an active or queued job.
     */
    public function cancelJob(string $jobId): bool
    {
        $response = Http::withHeaders($this->getHeaders())
            ->timeout(10)
            ->delete("{$this->baseUrl}/v1/jobs/{$jobId}");

        return $response->successful();
    }

    /**
     * Render a single frame preview still (returns raw PNG binary in ~1.5s).
     *
     * @param array $spec The scene-graph JSON
     * @param int|null $frame Exact frame number to render (e.g. 30 for 1.0s at 30fps)
     * @param float|null $timeSeconds Exact time in seconds to render
     * @return string Raw PNG image binary bytes
     */
    public function renderPreviewStill(array $spec, ?int $frame = 0, ?float $timeSeconds = null): string
    {
        $payload = [
            'json' => $spec,
            'mode' => 'still',
        ];

        if ($timeSeconds !== null) {
            $payload['time'] = $timeSeconds;
        } else {
            $payload['frame'] = $frame ?? 0;
        }

        $response = Http::withHeaders($this->getHeaders())
            ->timeout(20)
            ->post("{$this->baseUrl}/v1/preview", $payload);

        if (!$response->successful()) {
            throw new RuntimeException("Preview generation failed: {$response->body()}");
        }

        return $response->body();
    }

    /**
     * Validate a scene-graph JSON without queueing or rendering.
     *
     * @param array $spec
     * @return array { valid: bool, errors: array, warnings: array }
     */
    public function validateSpec(array $spec): array
    {
        $response = Http::withHeaders($this->getHeaders())
            ->timeout(10)
            ->post("{$this->baseUrl}/v1/validate", $spec);

        return $response->json();
    }

    /**
     * Get registered fonts.
     */
    public function getFonts(): array
    {
        $response = Http::withHeaders($this->getHeaders())
            ->get("{$this->baseUrl}/v1/fonts");

        return $response->json()['fonts'] ?? [];
    }

    /**
     * Get component definitions catalogue.
     */
    public function getComponents(): array
    {
        $response = Http::withHeaders($this->getHeaders())
            ->get("{$this->baseUrl}/v1/components");

        return $response->json()['components'] ?? [];
    }

    /**
     * Check render engine health.
     */
    public function getHealth(): array
    {
        $response = Http::timeout(5)->get("{$this->baseUrl}/v1/health");
        return $response->json();
    }

    /**
     * Verify the HMAC-SHA256 signature on an incoming webhook payload.
     *
     * @param string $payload Raw JSON body received in request
     * @param string|null $signatureHeader Value of 'x-signature' header (e.g., 'sha256=abcdef...')
     * @return bool
     */
    public function verifyWebhookSignature(string $payload, ?string $signatureHeader): bool
    {
        if (empty($signatureHeader) || !str_starts_with($signatureHeader, 'sha256=')) {
            return false;
        }

        $expectedHash = substr($signatureHeader, 7);
        $calculatedHash = hash_hmac('sha256', $payload, $this->webhookSecret);

        return hash_equals($expectedHash, $calculatedHash);
    }

    protected function getHeaders(): array
    {
        return [
            'x-api-key' => $this->apiKey,
            'Content-Type' => 'application/json',
            'Accept' => 'application/json',
        ];
    }
}
```

---

## 4. Webhook Controller (`App\Http\Controllers\ReelWebhookController`)

The render engine sends an HTTP POST request to `callbackUrl` upon job completion or failure, signed with HMAC-SHA256 in the `x-signature` header.

Create `app/Http/Controllers/ReelWebhookController.php`:

```php
<?php

namespace App\Http\Controllers;

use App\Services\ReelRenderService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Http;

class ReelWebhookController extends Controller
{
    public function handle(Request $request, ReelRenderService $renderService): JsonResponse
    {
        $rawPayload = $request->getContent();
        $signature = $request->header('x-signature');

        // 1. Verify HMAC signature
        if (!$renderService->verifyWebhookSignature($rawPayload, $signature)) {
            Log::warning('[ReelWebhook] Invalid HMAC signature received', [
                'ip' => $request->ip(),
                'signature' => $signature,
            ]);
            return response()->json(['error' => 'Invalid signature'], 401);
        }

        $data = $request->json()->all();
        $jobId = $data['jobId'] ?? 'unknown';
        $status = $data['status'] ?? 'unknown';

        Log::info("[ReelWebhook] Received job update for {$jobId} (Status: {$status})");

        if ($status === 'done') {
            $result = $data['result'] ?? [];
            $videoUrl = $result['videoUrl'] ?? null;
            $posterUrl = $result['posterUrl'] ?? null;
            $durationSeconds = $result['durationSeconds'] ?? 0;
            $sizeBytes = $result['sizeBytes'] ?? 0;

            // Optional: Download the MP4 file to Laravel's private/public storage disk
            // $localPath = "reels/{$jobId}.mp4";
            // $videoContents = Http::get($videoUrl)->body();
            // Storage::disk('s3')->put($localPath, $videoContents);

            // Update your database record
            // Reel::where('job_id', $jobId)->update([
            //     'status' => 'completed',
            //     'video_url' => $videoUrl,
            //     'poster_url' => $posterUrl,
            //     'duration' => $durationSeconds,
            //     'size_bytes' => $sizeBytes,
            // ]);

        } elseif ($status === 'failed') {
            $error = $data['error'] ?? [];
            Log::error("[ReelWebhook] Render failed for {$jobId}", $error);

            // Update your database record
            // Reel::where('job_id', $jobId)->update([
            //     'status' => 'failed',
            //     'error_message' => $error['message'] ?? 'Render failed',
            // ]);
        }

        return response()->json(['received' => true]);
    }
}
```

### Register the Route in `routes/api.php`:

```php
use App\Http\Controllers\ReelWebhookController;

Route::post('/webhooks/reel-render', [ReelWebhookController::class, 'handle'])
    ->name('webhooks.reel-render');
```

> **Important**: If you are using Laravel CSRF protection (web routes), ensure the webhook route is defined in `routes/api.php` or excluded from CSRF verification in `bootstrap/app.php` (Laravel 11) or `VerifyCsrfToken` middleware (Laravel 10).

---

## 5. Laravel Queue Job for Polling or Async Rendering

If you prefer queue workers rather than public webhooks (e.g., in local staging or isolated private networks), create `app/Jobs/RenderReelJob.php`:

```php
<?php

namespace App\Jobs;

use App\Services\ReelRenderService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Exception;

class RenderReelJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $timeout = 600; // 10 minutes
    public int $tries = 1;

    public function __construct(
        public array $spec,
        public int $reelId
    ) {}

    public function handle(ReelRenderService $engine): void
    {
        Log::info("Submitting reel render job for Reel #{$this->reelId}...");

        // 1. Submit job
        $submission = $engine->submitJob($this->spec);
        $jobId = $submission['jobId'];

        // 2. Poll until completed or failed
        $maxAttempts = 120; // 120 * 2s = 240 seconds max
        $attempt = 0;

        while ($attempt < $maxAttempts) {
            sleep(2);
            $attempt++;

            $status = $engine->getJobStatus($jobId);

            if ($status['status'] === 'done') {
                $result = $status['result'];
                Log::info("Reel #{$this->reelId} rendered successfully!", $result);

                // Update database
                // Reel::where('id', $this->reelId)->update([
                //     'video_url' => $result['videoUrl'],
                //     'poster_url' => $result['posterUrl'],
                //     'status' => 'ready',
                // ]);
                return;
            }

            if ($status['status'] === 'failed') {
                throw new Exception("Render engine failed: " . json_encode($status['error']));
            }
        }

        throw new Exception("Timed out waiting for render job {$jobId} to finish.");
    }
}
```

---

## 6. Controller Example: Generating and Submitting a Reel

Create `app/Http/Controllers/ReelController.php`:

```php
<?php

namespace App\Http\Controllers;

use App\Services\ReelRenderService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;

class ReelController extends Controller
{
    public function __construct(
        protected ReelRenderService $renderEngine
    ) {}

    /**
     * Submit a reel scene graph
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => 'nullable|string',
            'headline' => 'required|string',
            'subheadline' => 'nullable|string',
            'photo_url' => 'required|url',
            'audio_url' => 'nullable|url',
        ]);

        // Build the scene-graph JSON structure
        $sceneGraph = [
            'schemaVersion' => 1,
            'meta' => [
                'title' => $validated['title'] ?? 'Gujarati Festive Reel',
                'language' => 'gu',
            ],
            'canvas' => [
                'width' => 1080,
                'height' => 1920,
                'fps' => 30,
                'background' => '#0C1E7D',
            ],
            'safeZone' => [
                'top' => 250,
                'bottom' => 250,
                'left' => 50,
                'right' => 50,
            ],
            'fonts' => [
                ['family' => 'Noto Sans Gujarati', 'weight' => 700],
                ['family' => 'Noto Sans Gujarati', 'weight' => 900],
            ],
            'audio' => !empty($validated['audio_url']) ? [
                [
                    'id' => 'bgm',
                    'src' => $validated['audio_url'],
                    'volume' => 1.0,
                    'fadeInSeconds' => 0.5,
                    'fadeOutSeconds' => 0.5,
                ]
            ] : [],
            'scenes' => [
                [
                    'id' => 'scene_1',
                    'duration' => 5.0,
                    'elements' => [
                        [
                            'id' => 'bg',
                            'type' => 'gradientBackground',
                            'gradientType' => 'linear',
                            'angle' => 180,
                            'stops' => [
                                ['offset' => 0.0, 'color' => '#1A3BA8'],
                                ['offset' => 1.0, 'color' => '#0C1E7D'],
                            ],
                        ],
                        [
                            'id' => 'sparkles',
                            'type' => 'sparkles',
                            'count' => 30,
                        ],
                        [
                            'id' => 'fireworks',
                            'type' => 'fireworks',
                            'count' => 15,
                        ],
                        [
                            'id' => 'toran',
                            'type' => 'toran',
                            'style' => 'marigold',
                            'y' => 0,
                        ],
                        [
                            'id' => 'main_title',
                            'type' => 'text',
                            'text' => $validated['headline'],
                            'x' => '50%',
                            'y' => 450,
                            'anchor' => 'center',
                            'style' => [
                                'fontSize' => 120,
                                'fontWeight' => 900,
                                'color' => '#FFFFFF',
                                'fontFamily' => 'Noto Sans Gujarati',
                                'maxWidth' => 900,
                                'align' => 'center',
                            ],
                            'animation' => [
                                'in' => [
                                    'preset' => 'pop',
                                    'duration' => 0.6,
                                ],
                            ],
                        ],
                        [
                            'id' => 'person_cutout',
                            'type' => 'cutoutPhoto',
                            'src' => $validated['photo_url'],
                            'x' => '50%',
                            'y' => 1650,
                            'anchor' => 'bottomCenter',
                            'outline' => [
                                'color' => '#FFFFFF',
                                'width' => 8,
                            ],
                            'edgeFadePx' => 100,
                            'animation' => [
                                'in' => [
                                    'preset' => 'slideIn',
                                    'direction' => 'up',
                                    'duration' => 0.8,
                                ],
                            ],
                        ],
                    ],
                ],
            ],
            'output' => [
                'format' => 'mp4',
                'quality' => 'high',
                'fadeInSeconds' => 0.2,
                'fadeOutSeconds' => 0.3,
            ],
        ];

        // 1. Validate spec first
        $validation = $this->renderEngine->validateSpec($sceneGraph);
        if (!$validation['valid']) {
            return response()->json([
                'message' => 'Invalid reel specification',
                'errors' => $validation['errors'],
            ], 422);
        }

        // 2. Submit to render queue
        $submission = $this->renderEngine->submitJob($sceneGraph);

        return response()->json([
            'message' => 'Reel rendering queued',
            'jobId' => $submission['jobId'],
            'status' => $submission['status'],
            'warnings' => $validation['warnings'],
        ], 202);
    }

    /**
     * Generate an instant preview still image (frame 30 = 1.0s)
     */
    public function previewStill(Request $request)
    {
        $spec = $request->input('spec');
        $frame = $request->input('frame', 30);

        $pngBinary = $this->renderEngine->renderPreviewStill($spec, $frame);

        return response($pngBinary, 200, [
            'Content-Type' => 'image/png',
            'Content-Disposition' => 'inline; filename="preview.png"',
        ]);
    }
}
```

---

## 7. Handling Asset URLs (SSRF Protection Notice)

The render engine enforces strict security:
1. **Public HTTPS Only:** All URLs for images (`src`), audio (`src`), and fonts must use `https://`. `http://` or private IPs (`localhost`, `127.0.0.1`, `192.168.x.x`, `10.x.x.x`) are rejected by the SSRF validator.
2. **Local Development:** When testing locally where Laravel runs on `localhost`, use one of:
   - Publicly hosted assets on AWS S3, Cloudinary, Imgur, or CDN.
   - A tunnel like **Ngrok** (`https://xyz.ngrok-free.app/storage/...`) so the render engine can fetch your local Laravel storage over HTTPS.
   - Base64 data URIs: The engine accepts `data:image/png;base64,...` and `data:audio/mp3;base64,...` directly in `src`!
