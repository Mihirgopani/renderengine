# Reel Render Engine: Complete Component & Schema Reference

This reference documents the full scene-graph JSON schema and every component supported by the Reel Render Engine. Use this guide to programmatically construct, validate, and render reels from Laravel or LLM prompts.

---

## 1. Root Reel Specification (`ReelSpec`)

Every reel is described by a single JSON document with the following root schema:

```json
{
  "schemaVersion": 1,
  "meta": {
    "title": "Festive Announcement Reel",
    "language": "gu",
    "description": "Labh Pancham celebration reel"
  },
  "canvas": {
    "width": 1080,
    "height": 1920,
    "fps": 30,
    "background": "#0C1E7D"
  },
  "safeZone": {
    "top": 250,
    "bottom": 250,
    "left": 50,
    "right": 50
  },
  "fonts": [
    { "family": "Noto Sans Gujarati", "weight": 700, "style": "normal" },
    { "family": "Noto Sans Gujarati", "weight": 900, "style": "normal" },
    { "family": "Poppins", "weight": 700, "style": "normal" }
  ],
  "audio": [
    {
      "id": "bgm",
      "src": "https://cdn.example.com/audio/festive_bgm.mp3",
      "volume": 0.85,
      "start": 0,
      "fadeInSeconds": 0.5,
      "fadeOutSeconds": 0.8
    }
  ],
  "assets": {
    "leader": {
      "type": "image",
      "src": "https://cdn.example.com/photos/leader_cutout.png"
    }
  },
  "scenes": [
    {
      "id": "scene_intro",
      "duration": 4.5,
      "transition": { "type": "fade", "duration": 0.3 },
      "elements": [ /* ... elements array ... */ ]
    }
  ],
  "output": {
    "format": "mp4",
    "quality": "high",
    "fadeInSeconds": 0.2,
    "fadeOutSeconds": 0.3
  },
  "callbackUrl": "https://your-domain.com/api/webhooks/reel-render"
}
```

### Root Fields

| Field | Type | Default | Description |
|---|---|---|---|
| `schemaVersion` | `1` | `1` | Must be `1`. |
| `meta` | `object` | `{ title: "Untitled Reel" }` | Metadata: `title`, `language` (`gu`, `hi`, `en`), `description`. |
| `canvas` | `object` | `1080x1920 @ 30fps` | Resolution and frame rate: `width` (360-3840), `height` (360-3840), `fps` (15-60), `background` (hex). |
| `safeZone` | `object` | `top:250, bottom:250, left:50, right:50` | Safe area in px to avoid Instagram / YouTube UI overlays. Pre-flight emits warnings if text enters these zones. |
| `fonts` | `array` | `[]` | List of fonts used. Families must be registered: `Noto Sans Gujarati`, `Noto Sans Devanagari`, `Poppins`, `Rozha One`. |
| `audio` | `array` | `[]` | Background music / voice tracks. Accepts public HTTPS URL or base64 data URI. |
| `assets` | `object` | `{}` | Key-value dictionary of reusable assets (`image`, `audio`, `video`, `font`). Elements can reference `assetId`. |
| `scenes` | `array` | `[min 1, max 30]` | Ordered sequence of scenes rendered chronologically. |
| `output` | `object` | `format: "mp4", quality: "high"` | Video output settings and audio fade in/out durations. |
| `callbackUrl` | `string` | `undefined` | Optional webhook URL notified with signed HMAC-SHA256 upon completion or failure. |

---

## 2. Common Element Base Properties

Every element inside `scene.elements` inherits these common base properties:

```json
{
  "id": "unique_element_id",
  "type": "text | shape | image | cutoutPhoto | chip | card | group | gradientBackground | ...",
  "x": "50%",
  "y": 500,
  "anchor": "center",
  "width": 800,
  "height": 200,
  "rotation": 0,
  "opacity": 1.0,
  "scale": 1.0,
  "at": 0.0,
  "until": 4.5,
  "zIndex": 10,
  "animation": { ... }
}
```

### Base Properties Definition

- **`x`, `y` (Coordinates):** Can be specified as a number in pixels (e.g., `540`, `1200`) or a percentage string relative to canvas size (e.g., `"50%"`, `"-5%"`).
- **`anchor`:** Origin point of the element used for alignment and positioning:
  - `"center"` (default), `"topLeft"`, `"topCenter"`, `"topRight"`, `"centerLeft"`, `"centerRight"`, `"bottomLeft"`, `"bottomCenter"`, `"bottomRight"`.
- **`at`, `until` (Timing in seconds):**
  - `at`: Time within the scene when the element becomes visible (default `0`).
  - `until`: Time within the scene when the element disappears. If omitted, element remains until the end of the scene.
- **`zIndex`:** Visual layering order (higher numbers render on top).

---

## 3. Animation System

Elements can define `in`, `out`, and `loop` animations:

```json
"animation": {
  "in": {
    "preset": "pop",
    "direction": "up",
    "at": 0.2,
    "duration": 0.5,
    "easing": "easeOutBack"
  },
  "out": {
    "preset": "fadeIn",
    "at": 4.0,
    "duration": 0.4
  },
  "loop": {
    "preset": "float",
    "amplitude": 12,
    "frequency": 1.5
  }
}
```

### Supported Animation Presets
- `fadeIn`: Smooth opacity transition from 0 to 1.
- `pop`: Bouncy spring scale up from 0 to 1 (ideal for titles, chips, and stamps).
- `scaleIn`: Smooth exponential scale up.
- `slideIn`: Translates from off-screen or offset in `direction`: `"up"`, `"down"`, `"left"`, or `"right"`.
- `typewriter`: Letter-by-letter reveal for text elements.
- `wipe`: Linear horizontal clip reveal.
- `float` (loop): Gentle sinusoidal floating oscillation.
- `pulse` (loop): Continuous rhythmic breathing scale.
- `spin` / `rotate` (loop): Continuous rotation.

### Supported Easings
`"linear"`, `"easeInQuad"`, `"easeOutQuad"`, `"easeInOutQuad"`, `"easeInCubic"`, `"easeOutCubic"` (default), `"easeInOutCubic"`, `"easeInBack"`, `"easeOutBack"`, `"easeInOutBack"`, `"spring"`.

---

## 4. Complete Component Catalogue (19 Components)

### 1. `text` (Core Typography)
Single-line or multi-line text with full complex-script shaping for Gujarati, Hindi, and English. Features automatic single-line font-scaling (`fitText`), stroke, shadow, and gradient fills.

```json
{
  "id": "headline",
  "type": "text",
  "text": "શુભ લાભ",
  "x": "50%",
  "y": 392,
  "anchor": "center",
  "style": {
    "fontFamily": "Noto Sans Gujarati",
    "fontSize": 150,
    "fontWeight": 900,
    "fontStyle": "normal",
    "color": "#FFFFFF",
    "maxWidth": 900,
    "align": "center",
    "stroke": {
      "color": "#0C1E7D",
      "width": 4
    },
    "shadow": {
      "x": 0,
      "y": 8,
      "blur": 16,
      "color": "#00000088"
    }
  },
  "animation": {
    "in": { "preset": "pop", "duration": 0.6 }
  }
}
```

| Prop | Type | Default | Description |
|---|---|---|---|
| `text` | `string` | **Required** | Content text (max 2000 characters). |
| `style.fontFamily` | `string` | `"Noto Sans Gujarati"` | Bundled fonts: `Noto Sans Gujarati`, `Noto Sans Devanagari`, `Poppins`, `Rozha One`. |
| `style.fontSize` | `number` | `48` | Font size in px (8 to 400). |
| `style.fontWeight` | `number \| string` | `700` | 400 (regular), 700 (bold), 900 (black). |
| `style.color` | `string` | `"#FFFFFF"` | Text color hex. |
| `style.maxWidth` | `number` | `canvasWidth - 100` | When text width exceeds `maxWidth`, automatically shrinks font size on a single line. |
| `style.align` | `left \| center \| right` | `"center"` | Horizontal text alignment. |
| `style.gradient` | `object` | `undefined` | `{ colors: ["#FFF", "#FFD700"], angle: 90 }`. |
| `style.stroke` | `object` | `undefined` | `{ color: "#000", width: 2 }`. |
| `style.shadow` | `object` | `undefined` | `{ x: 0, y: 4, blur: 8, color: "#00000088" }`. |

---

### 2. `shape` (Vector Geometries)
Vector shapes including rectangles, rounded boxes, circles, polygons, lines, and traditional auspicious **swastik** emblems.

```json
{
  "id": "auspicious_swastik",
  "type": "shape",
  "shape": "swastik",
  "x": 180,
  "y": 390,
  "width": 110,
  "height": 110,
  "fill": "#FFFFFF",
  "anchor": "center"
}
```

| Prop | Type | Default | Description |
|---|---|---|---|
| `shape` / `shapeType` | `string` | `"rectangle"` | `"rectangle"`, `"roundedRectangle"`, `"circle"`, `"polygon"`, `"line"`, `"swastik"`. |
| `fill` | `string` | `undefined` | Solid fill color hex. |
| `fillGradient` | `object` | `undefined` | `{ type: "linear" \| "radial", angle: 90, stops: [{ offset: 0, color: "#FFF" }, ...] }`. |
| `stroke` | `object` | `undefined` | `{ color: "#FFD700", width: 4 }`. |
| `borderRadius` | `number` | `0` | Corner radius in px for rectangles. |
| `points` | `Array<[x, y]>` | `undefined` | Polygon or line vertex coordinates. |

---

### 3. `image` (Bitmap & Vector Graphics)
Renders PNG, JPEG, WebP, or SVG graphics with object-fit scaling, border radius, and drop shadow.

```json
{
  "id": "partner_logo",
  "type": "image",
  "src": "https://cdn.example.com/logo.png",
  "x": "50%",
  "y": 180,
  "width": 240,
  "height": 80,
  "objectFit": "contain",
  "anchor": "center"
}
```

| Prop | Type | Default | Description |
|---|---|---|---|
| `src` | `string` | Optional | HTTPS image URL or base64 data URI. |
| `assetId` | `string` | Optional | Asset key referencing root `assets` map. |
| `objectFit` | `string` | `"cover"` | `"cover"`, `"contain"`, `"fill"`, `"none"`. |
| `borderRadius` | `number` | `0` | Corner rounding in px. |
| `shadow` | `object` | `undefined` | `{ x, y, blur, color }` drop shadow. |

---

### 4. `cutoutPhoto` (Transparent Character Cutouts)
Designed for politician, celebrity, and product PNG cutouts. Renders a tight 8-directional contour outline (white/gold), ambient glow, drop shadow, and a soft gradient bottom edge fade so the torso blends seamlessly.

```json
{
  "id": "leader_portrait",
  "type": "cutoutPhoto",
  "src": "https://cdn.example.com/leader_cutout.png",
  "x": "50%",
  "y": 1650,
  "anchor": "bottomCenter",
  "outline": {
    "color": "#FFFFFF",
    "width": 8
  },
  "glow": {
    "color": "#FFD700",
    "blur": 30,
    "spread": 5
  },
  "edgeFadePx": 120,
  "animation": {
    "in": { "preset": "slideIn", "direction": "up", "duration": 0.7 }
  }
}
```

| Prop | Type | Default | Description |
|---|---|---|---|
| `src` / `assetId` | `string` | **Required** | Transparent PNG URL or asset key. |
| `outline` | `object` | `{ color: "#FFF", width: 6 }` | Tight contour stroke around the subject. |
| `glow` | `object` | `undefined` | Ambient aura `{ color, blur, spread }`. |
| `edgeFadePx` | `number` | `120` | Size of soft gradient fade at the bottom edge in px. |

---

### 5. `chip` (Pill Badge)
Rounded badge pill for slogans, dates, tags, and category labels. Automatically dimensions width based on text content + padding.

```json
{
  "id": "slogan_badge",
  "type": "chip",
  "text": "દરેક કામમાં લાભ • દરેક ઘરમાં ખુશહાલી",
  "x": "50%",
  "y": 1390,
  "anchor": "center",
  "style": {
    "fontSize": 38,
    "fontWeight": 900,
    "color": "#0C1E7D",
    "background": "#FFFFFF",
    "maxWidth": 980,
    "paddingX": 32,
    "paddingY": 14,
    "borderRadius": 40
  },
  "animation": {
    "in": { "preset": "pop", "at": 0.4, "duration": 0.5 }
  }
}
```

| Prop | Type | Default | Description |
|---|---|---|---|
| `text` | `string` | **Required** | Badge text content. |
| `icon` | `string` | `undefined` | Optional emoji or prefix icon. |
| `style.color` / `textColor` | `string` | `"#FFFFFF"` | Text color hex. |
| `style.background` | `string` | `"#FFFFFF22"` | Background color hex. |
| `style.fontSize` | `number` | `28` | Font size in px. |
| `style.paddingX` | `number` | `24` | Horizontal padding in px. |
| `style.paddingY` | `number` | `10` | Vertical padding in px. |
| `style.borderRadius` | `number` | `24` | Pill corner curvature in px. |
| `style.maxWidth` | `number` | `undefined` | Maximum width constraint. |

---

### 6. `card` (Container Card)
Layout container with background fill, border, shadow, optional vertical accent stripe, and a nested `elements` slot.

```json
{
  "id": "footer_card",
  "type": "card",
  "x": "50%",
  "y": 1547,
  "width": 1008,
  "height": 190,
  "radius": 30,
  "fill": "#FFFFFF",
  "accentStripe": {
    "color": "#CC182C",
    "width": 22
  },
  "elements": [
    {
      "id": "card_text",
      "type": "text",
      "text": "સૌને લાભ પાંચમની હાર્દિક શુભકામનાઓ",
      "x": "50%",
      "y": "50%",
      "anchor": "center",
      "style": {
        "fontSize": 44,
        "fontWeight": 900,
        "color": "#0C1E7D"
      }
    }
  ]
}
```

| Prop | Type | Default | Description |
|---|---|---|---|
| `fill` / `backgroundColor` | `string` | `undefined` | Solid background color. |
| `backgroundGradient` | `object` | `undefined` | `{ type, angle, stops }` gradient. |
| `radius` / `borderRadius` | `number` | `16` | Corner rounding in px. |
| `border` | `object` | `undefined` | `{ color: "#FFD700", width: 2 }`. |
| `accentStripe` | `object` | `undefined` | Decorative edge bar `{ color: "#CC182C", width: 22 }`. |
| `elements` | `array` | `[]` | Child `ReelElement` array rendered inside the card. |

---

### 7. `group` (Transform Group)
Logical container to transform, translate, scale, or animate multiple child elements as a single unified layer.

```json
{
  "id": "hero_banner_group",
  "type": "group",
  "x": "50%",
  "y": 500,
  "animation": {
    "in": { "preset": "scaleIn", "duration": 0.6 }
  },
  "elements": [
    { "id": "t1", "type": "text", "text": "Headline", "y": -40 },
    { "id": "t2", "type": "text", "text": "Subheadline", "y": 40 }
  ]
}
```

---

### 8. `gradientBackground` (Canvas Gradient)
Full canvas linear or radial gradient layer.

```json
{
  "id": "deep_blue_bg",
  "type": "gradientBackground",
  "gradientType": "linear",
  "angle": 180,
  "stops": [
    { "offset": 0.0, "color": "#1A3BA8" },
    { "offset": 1.0, "color": "#0C1E7D" }
  ]
}
```

---

### 9. `fireworks` (Deterministic Particle Bursts)
Physics-based particle firework explosions. Can be random seeded or given explicit burst locations and schedules.

```json
{
  "id": "fireworks_display",
  "type": "fireworks",
  "seed": 42,
  "intensity": 1.2,
  "bursts": [
    { "x": 270, "y": 640, "at": 0.2, "color": "#FFD65A" },
    { "x": 820, "y": 520, "at": 0.6, "color": "#FFFFFF" },
    { "x": "50%", "y": 400, "at": 1.0, "colors": ["#FF4500", "#FFD700"] }
  ]
}
```

---

### 10. `confetti` (Festive Falling Pieces)
Drifting, rotating paper confetti with realistic 3D flutter.

```json
{
  "id": "celebration_confetti",
  "type": "confetti",
  "seed": 88,
  "count": 60,
  "speed": 1.2,
  "colors": ["#FFD700", "#FF4500", "#32CD32", "#1E90FF", "#FFFFFF"]
}
```

---

### 11. `sparkles` (Twinkling Starlight)
Twinkling 4-point star sparkles across the entire canvas or constrained to a bounding rectangle.

```json
{
  "id": "header_sparkles",
  "type": "sparkles",
  "count": 80,
  "size": 18,
  "colors": ["#FFD700", "#FFFFFF"],
  "area": {
    "x": 0,
    "y": 200,
    "width": 1080,
    "height": 700
  }
}
```

---

### 12. `mandala` (Sacred Rangoli Pattern)
Rotating sacred geometric mandala / rangoli wheel with multi-petal symmetry.

```json
{
  "id": "sacred_mandala",
  "type": "mandala",
  "x": 540,
  "y": 1000,
  "size": 900,
  "opacity": 0.22,
  "petals": 16,
  "rotationDegreesPerSecond": -8,
  "colors": ["#FFD700", "#FFFFFF44"]
}
```

---

### 13. `diyaRow` (Traditional Oil Lamps)
Row of traditional Indian clay oil lamps with procedural flickering flames.

```json
{
  "id": "bottom_diyas",
  "type": "diyaRow",
  "x": 540,
  "y": 1780,
  "anchor": "center",
  "count": 7,
  "spacing": 130,
  "size": 85,
  "flameColor": "#FFA500",
  "flickerIntensity": 0.35
}
```

---

### 14. `lantern` (Swinging Kandils / Lanterns)
Traditional hanging festive lanterns that sway realistically with pendulum physics.

```json
{
  "id": "left_kandil",
  "type": "lantern",
  "x": 120,
  "y": 220,
  "size": 80,
  "color": "#FF4500",
  "swingDegrees": 6,
  "swingIntensity": 0.25
}
```

---

### 15. `toran` (Festive Garland)
Draped marigold or mango leaves garland hung along the top edge of the frame.

```json
{
  "id": "festive_toran",
  "type": "toran",
  "style": "marigold",
  "y": 0,
  "drapeHeight": 75,
  "flowerColors": ["#FF8C00", "#FFD700", "#228B22"]
}
```

---

### 16. `flagWave` (Waving Flag Effect)
Animated waving banner displaying national or party colours.

```json
{
  "id": "tricolor_wave",
  "type": "flagWave",
  "colors": ["#FF9933", "#FFFFFF", "#128807"],
  "waveSpeed": 2.5,
  "waveAmplitude": 18
}
```

---

### 17. `diagonalPanel` (Angled Polygon Banner)
Decorative angled banner panel using SVG polygon points with a colored top-edge highlight stripe.

```json
{
  "id": "angled_panel",
  "type": "diagonalPanel",
  "points": [
    [0, 880],
    [1080, 560],
    [1080, 1700],
    [0, 1700]
  ],
  "fill": {
    "from": "#DE203A",
    "to": "#A00C20"
  },
  "edgeStripe": {
    "color": "#FFFFFF",
    "width": 36
  }
}
```

---

### 18. `ribbon` (Decorative Gradient Stripe)
Angled or horizontal decorative ribbon divider.

```json
{
  "id": "tricolor_ribbon",
  "type": "ribbon",
  "x": "50%",
  "y": 1470,
  "anchor": "center",
  "width": 560,
  "height": 14,
  "colors": ["#CC182C", "#FFFFFF", "#0C1E7D"]
}
```

---

### 19. `particles` (Floating Petals & Dust)
Atmospheric drifting elements: `"petals"`, `"snow"`, `"rain"`, or `"dust"`.

```json
{
  "id": "rose_petals",
  "type": "particles",
  "particleType": "petals",
  "count": 40,
  "speed": 1.0,
  "colors": ["#FF69B4", "#FF1493", "#FFD700"]
}
```

---

## 5. Complete Production Reel Example

Below is a complete, valid scene-graph JSON rendering a Gujarati festive reel with audio, background gradient, particles, swastik shapes, typography, chips, cutout photo, and card container:

```json
{
  "schemaVersion": 1,
  "meta": {
    "title": "Labh Pancham Celebrations",
    "language": "gu"
  },
  "canvas": {
    "width": 1080,
    "height": 1920,
    "fps": 30,
    "background": "#0C1E7D"
  },
  "safeZone": {
    "top": 250,
    "bottom": 250,
    "left": 50,
    "right": 50
  },
  "fonts": [
    { "family": "Noto Sans Gujarati", "weight": 700 },
    { "family": "Noto Sans Gujarati", "weight": 900 }
  ],
  "audio": [
    {
      "id": "festive_music",
      "src": "https://cdn.example.com/audio/festive_beat.mp3",
      "volume": 0.8,
      "fadeInSeconds": 0.3,
      "fadeOutSeconds": 0.5
    }
  ],
  "scenes": [
    {
      "id": "main_scene",
      "duration": 5.0,
      "elements": [
        {
          "id": "bg",
          "type": "gradientBackground",
          "gradientType": "linear",
          "angle": 180,
          "stops": [
            { "offset": 0, "color": "#1A3BA8" },
            { "offset": 1, "color": "#0C1E7D" }
          ]
        },
        {
          "id": "toran",
          "type": "toran",
          "style": "marigold",
          "drapeHeight": 70
        },
        {
          "id": "spk",
          "type": "sparkles",
          "count": 60,
          "area": { "x": 0, "y": 250, "width": 1080, "height": 800 }
        },
        {
          "id": "fw",
          "type": "fireworks",
          "bursts": [
            { "at": 0.3, "x": 250, "y": 600, "color": "#FFD65A" },
            { "at": 0.8, "x": 830, "y": 500, "color": "#FFFFFF" }
          ]
        },
        {
          "id": "swastik_left",
          "type": "shape",
          "shape": "swastik",
          "x": 190,
          "y": 390,
          "width": 110,
          "height": 110,
          "fill": "#FFFFFF",
          "anchor": "center"
        },
        {
          "id": "swastik_right",
          "type": "shape",
          "shape": "swastik",
          "x": 890,
          "y": 390,
          "width": 110,
          "height": 110,
          "fill": "#FFFFFF",
          "anchor": "center"
        },
        {
          "id": "main_title",
          "type": "text",
          "text": "શુભ લાભ",
          "x": "50%",
          "y": 392,
          "anchor": "center",
          "style": {
            "fontFamily": "Noto Sans Gujarati",
            "fontSize": 150,
            "fontWeight": 900,
            "color": "#FFFFFF",
            "maxWidth": 900,
            "align": "center"
          },
          "animation": {
            "in": { "preset": "pop", "duration": 0.6 }
          }
        },
        {
          "id": "banner_panel",
          "type": "diagonalPanel",
          "points": [
            [0, 880],
            [1080, 560],
            [1080, 1700],
            [0, 1700]
          ],
          "fill": {
            "from": "#DE203A",
            "to": "#A00C20"
          },
          "edgeStripe": {
            "color": "#FFFFFF",
            "width": 36
          }
        },
        {
          "id": "slogan_chip",
          "type": "chip",
          "text": "દરેક કામમાં લાભ • દરેક ઘરમાં ખુશહાલી",
          "x": "50%",
          "y": 1390,
          "anchor": "center",
          "style": {
            "fontSize": 38,
            "fontWeight": 900,
            "color": "#0C1E7D",
            "background": "#FFFFFF",
            "maxWidth": 980
          },
          "animation": {
            "in": { "preset": "pop", "at": 0.3, "duration": 0.5 }
          }
        },
        {
          "id": "leader_photo",
          "type": "cutoutPhoto",
          "src": "https://cdn.example.com/photos/leader.png",
          "x": "50%",
          "y": 1640,
          "anchor": "bottomCenter",
          "outline": { "color": "#FFFFFF", "width": 8 },
          "edgeFadePx": 100,
          "animation": {
            "in": { "preset": "slideIn", "direction": "up", "duration": 0.7 }
          }
        },
        {
          "id": "footer_card",
          "type": "card",
          "x": "50%",
          "y": 1547,
          "width": 1008,
          "height": 190,
          "radius": 30,
          "fill": "#FFFFFF",
          "accentStripe": { "color": "#CC182C", "width": 22 },
          "elements": [
            {
              "id": "greeting_text",
              "type": "text",
              "text": "સૌને લાભ પાંચમની હાર્દિક શુભકામનાઓ",
              "x": "50%",
              "y": "50%",
              "anchor": "center",
              "style": {
                "fontFamily": "Noto Sans Gujarati",
                "fontSize": 44,
                "fontWeight": 900,
                "color": "#0C1E7D"
              }
            }
          ]
        }
      ]
    }
  ],
  "output": {
    "format": "mp4",
    "quality": "high",
    "fadeInSeconds": 0.25,
    "fadeOutSeconds": 0.35
  }
}
```
