import { z } from "zod";

export const REGISTERED_FONT_FAMILIES = [
  "Noto Sans Gujarati",
  "Noto Sans Devanagari",
  "Poppins",
  "Rozha One",
] as const;

export type RegisteredFontFamily = (typeof REGISTERED_FONT_FAMILIES)[number];

const hexColorRegex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
export const ColorSchema = z
  .string()
  .refine(
    (val) => hexColorRegex.test(val) || val === "transparent" || val.startsWith("rgba(") || val.startsWith("rgb("),
    { message: "Must be a valid hex color (#RGB, #RGBA, #RRGGBB, #RRGGBBAA), rgb/rgba, or 'transparent'" }
  );

export const CoordinateSchema = z.union([
  z.number(),
  z.string().regex(/^-?\d+(\.\d+)?%$/, "Percentage must be format like '50%' or '-10%'"),
]);

export const AnchorSchema = z
  .enum([
    "center",
    "topLeft",
    "topCenter",
    "topRight",
    "centerLeft",
    "centerRight",
    "bottomLeft",
    "bottomCenter",
    "bottomRight",
  ])
  .default("center");

export const EasingSchema = z
  .enum([
    "linear",
    "easeInQuad",
    "easeOutQuad",
    "easeInOutQuad",
    "easeInCubic",
    "easeOutCubic",
    "easeInOutCubic",
    "easeInBack",
    "easeOutBack",
    "easeInOutBack",
    "spring",
  ])
  .default("easeOutCubic");

export const AnimationPresetNameSchema = z.enum([
  "fadeIn",
  "slideIn",
  "scaleIn",
  "pop",
  "wipe",
  "typewriter",
  "float",
  "pulse",
  "shake",
  "rotate",
  "spin",
]);

export const TweenSchema = z.object({
  property: z.enum(["x", "y", "scale", "scaleX", "scaleY", "opacity", "rotation"]),
  from: z.number(),
  to: z.number(),
  at: z.number().min(0).default(0),
  duration: z.number().min(0.01),
  easing: EasingSchema.optional(),
}).strict();

export const AnimationInSchema = z.object({
  preset: AnimationPresetNameSchema.optional(),
  direction: z.enum(["up", "down", "left", "right"]).optional(),
  from: z.number().optional(),
  distance: z.number().optional(),
  at: z.number().min(0).default(0),
  duration: z.number().min(0.01).default(0.5),
  easing: EasingSchema.optional(),
  tweens: z.array(TweenSchema).optional(),
}).strict();

export const AnimationOutSchema = z.object({
  preset: AnimationPresetNameSchema.optional(),
  direction: z.enum(["up", "down", "left", "right"]).optional(),
  to: z.number().optional(),
  distance: z.number().optional(),
  at: z.number().min(0).optional(),
  duration: z.number().min(0.01).default(0.5),
  easing: EasingSchema.optional(),
  tweens: z.array(TweenSchema).optional(),
}).strict();

export const AnimationLoopSchema = z.object({
  preset: z.enum(["float", "pulse", "shake", "rotate", "spin"]),
  amplitude: z.number().optional(),
  frequency: z.number().optional(),
  duration: z.number().min(0.1).optional(),
  speed: z.number().optional(),
}).strict();

export const ElementAnimationSchema = z.object({
  in: AnimationInSchema.optional(),
  out: AnimationOutSchema.optional(),
  loop: AnimationLoopSchema.optional(),
}).strict();

// Common element base properties
export const BaseElementSchema = z.object({
  id: z.string().min(1),
  x: CoordinateSchema.default("50%"),
  y: CoordinateSchema.default("50%"),
  anchor: AnchorSchema.default("center"),
  width: CoordinateSchema.optional(),
  height: CoordinateSchema.optional(),
  rotation: z.number().default(0),
  opacity: z.number().min(0).max(1).default(1),
  scale: z.number().min(0).default(1),
  at: z.number().min(0).default(0),
  until: z.number().min(0).optional(),
  zIndex: z.number().default(0),
  animation: ElementAnimationSchema.optional(),
});

// 1. Text
export const TextShadowSchema = z.object({
  x: z.number().default(0),
  y: z.number().default(4),
  blur: z.number().min(0).default(8),
  color: ColorSchema.default("#00000088"),
  opacity: z.number().min(0).max(1).optional(),
}).strict();

export const TextStrokeSchema = z.object({
  color: ColorSchema,
  width: z.number().min(0).default(1),
}).strict();

export const TextStyleSchema = z.object({
  fontFamily: z.string().default("Noto Sans Gujarati"),
  fontSize: z.number().min(8).max(400).default(48),
  fontWeight: z.union([z.number(), z.string()]).default(700),
  fontStyle: z.enum(["normal", "italic"]).default("normal"),
  color: ColorSchema.default("#FFFFFF"),
  gradient: z
    .object({
      colors: z.array(ColorSchema).min(2),
      angle: z.number().default(90),
    })
    .strict()
    .optional(),
  stroke: TextStrokeSchema.optional(),
  shadow: TextShadowSchema.optional(),
  maxWidth: z.number().min(10).optional(),
  maxHeight: z.number().min(10).optional(),
  lineHeight: z.number().min(0.5).max(3).optional(),
  letterSpacing: z.number().optional(),
  align: z.enum(["left", "center", "right"]).default("center"),
  textTransform: z.enum(["none", "uppercase", "lowercase", "capitalize"]).default("none"),
}).strict();

export const TextElementSchema = BaseElementSchema.extend({
  type: z.literal("text"),
  text: z.string().max(2000),
  style: TextStyleSchema.default({
    fontFamily: "Noto Sans Gujarati",
    fontSize: 48,
    fontWeight: 700,
    fontStyle: "normal",
    color: "#FFFFFF",
    align: "center",
    textTransform: "none",
  }),
}).strict();

// 2. Shape
export const ShapeElementSchema = BaseElementSchema.extend({
  type: z.literal("shape"),
  shape: z.enum(["rectangle", "roundedRectangle", "circle", "polygon", "line", "swastik"]).optional(),
  shapeType: z.enum(["rectangle", "roundedRectangle", "circle", "polygon", "line", "swastik"]).default("rectangle"),
  fill: ColorSchema.optional(),
  fillGradient: z
    .object({
      type: z.enum(["linear", "radial"]).default("linear"),
      angle: z.number().default(90),
      stops: z.array(z.object({ offset: z.number().min(0).max(1), color: ColorSchema }).strict()).min(2),
    })
    .strict()
    .optional(),
  stroke: z.object({ color: ColorSchema, width: z.number().min(0) }).strict().optional(),
  borderRadius: z.number().min(0).default(0),
  points: z.array(z.tuple([z.number(), z.number()])).optional(), // for polygon or line
  clip: z.boolean().default(false),
}).strict();

// 3. Image
export const ImageElementSchema = BaseElementSchema.extend({
  type: z.literal("image"),
  src: z.string().min(1).optional(),
  assetId: z.string().optional(),
  objectFit: z.enum(["cover", "contain", "fill", "none"]).default("cover"),
  borderRadius: z.number().min(0).default(0),
  shadow: TextShadowSchema.optional(),
  mask: z.string().optional(),
}).strict();

// 4. Cutout Photo
export const CutoutPhotoElementSchema = BaseElementSchema.extend({
  type: z.literal("cutoutPhoto"),
  src: z.string().min(1).optional(),
  assetId: z.string().optional(),
  outline: z.object({ color: ColorSchema.default("#FFFFFF"), width: z.number().min(0).default(6) }).strict().optional(),
  glow: z
    .object({
      color: ColorSchema.default("#FFD700"),
      blur: z.number().min(0).default(20),
      spread: z.number().default(0),
    })
    .strict()
    .optional(),
  shadow: TextShadowSchema.optional(),
  edgeFade: z
    .object({
      direction: z.enum(["bottom", "top", "none"]).default("bottom"),
      size: z.number().min(0).max(500).default(120),
    })
    .strict()
    .optional(),
  edgeFadePx: z.number().min(0).optional(),
}).strict();

// 5. Chip
export const ChipElementSchema = BaseElementSchema.extend({
  type: z.literal("chip"),
  text: z.string().max(200),
  icon: z.string().optional(),
  style: z
    .object({
      color: ColorSchema.optional(),
      textColor: ColorSchema.optional(),
      background: ColorSchema.optional(),
      backgroundColor: ColorSchema.optional(),
      borderColor: ColorSchema.optional(),
      borderWidth: z.number().min(0).default(0),
      borderRadius: z.number().min(0).default(24),
      fontSize: z.number().min(10).max(100).default(28),
      fontFamily: z.string().default("Noto Sans Gujarati"),
      fontWeight: z.union([z.number(), z.string()]).default(700),
      paddingX: z.number().min(0).default(24),
      paddingY: z.number().min(0).default(10),
      maxWidth: CoordinateSchema.optional(),
    })
    .strict()
    .default({
      backgroundColor: "#FFFFFF22",
      textColor: "#FFFFFF",
      borderWidth: 0,
      borderRadius: 24,
      fontSize: 28,
      fontFamily: "Noto Sans Gujarati",
      fontWeight: 700,
      paddingX: 24,
      paddingY: 10,
    }),
}).strict();

// 6. Card (can contain child elements)
export type CardElement = z.infer<typeof BaseElementSchema> & {
  type: "card";
  backgroundColor?: string;
  fill?: string;
  backgroundGradient?: {
    type?: "linear" | "radial";
    angle?: number;
    stops: Array<{ offset: number; color: string }>;
  };
  borderRadius?: number;
  radius?: number;
  border?: { color: string; width: number };
  shadow?: z.infer<typeof TextShadowSchema>;
  padding?: number;
  accentStripe?: { color: string; width: number };
  elements?: ReelElement[];
};

// 7. Group (transforms children together)
export type GroupElement = z.infer<typeof BaseElementSchema> & {
  type: "group";
  elements: ReelElement[];
};

// 8. Gradient Background
export const GradientBackgroundElementSchema = BaseElementSchema.extend({
  type: z.literal("gradientBackground"),
  gradientType: z.enum(["linear", "radial"]).default("linear"),
  angle: z.number().default(180),
  stops: z
    .array(
      z.object({
        offset: z.number().min(0).max(1),
        color: ColorSchema,
      }).strict()
    )
    .min(2),
  animated: z.boolean().default(false),
}).strict();

// 9. Video
export const VideoElementSchema = BaseElementSchema.extend({
  type: z.literal("video"),
  src: z.string().min(1),
  objectFit: z.enum(["cover", "contain", "fill", "none"]).default("cover"),
  loop: z.boolean().default(true),
  muted: z.boolean().default(true),
}).strict();

// 10. Audio element in scene
export const AudioElementSchema = BaseElementSchema.extend({
  type: z.literal("audio"),
  src: z.string().min(1),
  volume: z.number().min(0).max(2).default(1),
  trimStart: z.number().min(0).default(0),
  trimEnd: z.number().min(0).optional(),
  fadeInSeconds: z.number().min(0).default(0),
  fadeOutSeconds: z.number().min(0).default(0),
}).strict();

// Effects: 11..21
export const FireworksBurstSchema = z.object({
  x: CoordinateSchema,
  y: CoordinateSchema,
  at: z.number().min(0),
  color: ColorSchema.optional(),
  colors: z.array(ColorSchema).optional(),
}).strict();

export const FireworksElementSchema = BaseElementSchema.extend({
  type: z.literal("fireworks"),
  seed: z.number().default(42),
  colors: z.array(ColorSchema).default(["#FFD700", "#FF4500", "#00FFFF", "#FF1493"]),
  intensity: z.number().min(0.1).max(5).default(1),
  count: z.number().int().min(1).max(50).default(12),
  bursts: z.array(FireworksBurstSchema).optional(),
}).strict();

export const ConfettiElementSchema = BaseElementSchema.extend({
  type: z.literal("confetti"),
  seed: z.number().default(77),
  colors: z.array(ColorSchema).default(["#FFD700", "#FF4500", "#32CD32", "#1E90FF", "#FF1493"]),
  count: z.number().int().min(5).max(300).default(70),
  speed: z.number().min(0.1).max(5).default(1),
}).strict();

export const SparklesElementSchema = BaseElementSchema.extend({
  type: z.literal("sparkles"),
  seed: z.number().default(101),
  colors: z.array(ColorSchema).default(["#FFD700", "#FFFFFF", "#FFF8DC"]),
  count: z.number().int().min(3).max(200).default(25),
  size: z.number().min(4).max(60).default(16),
  speed: z.number().min(0.1).max(5).default(1),
  area: z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }).strict().optional(),
}).strict();

export const MandalaElementSchema = BaseElementSchema.extend({
  type: z.literal("mandala"),
  seed: z.number().default(1),
  colors: z.array(ColorSchema).default(["#FFD700", "#FFFFFF44"]),
  size: z.number().min(50).max(2000).default(600),
  opacity: z.number().min(0).max(1).default(0.4),
  rotationSpeed: z.number().default(10), // degrees per second
  rotationDegreesPerSecond: z.number().optional(),
  petals: z.number().int().min(4).max(32).default(12),
}).strict();

export const DiyaRowElementSchema = BaseElementSchema.extend({
  type: z.literal("diyaRow"),
  count: z.number().int().min(1).max(20).default(5),
  flameColor: ColorSchema.default("#FFA500"),
  flickerIntensity: z.number().min(0).max(1).default(0.3),
  spacing: z.number().min(20).default(120),
  size: z.number().min(20).max(300).default(80),
  seed: z.number().optional(),
}).strict();

export const LanternElementSchema = BaseElementSchema.extend({
  type: z.literal("lantern"),
  count: z.number().int().min(1).max(10).default(3),
  swingIntensity: z.number().min(0).max(1).default(0.2),
  swingDegrees: z.number().optional(),
  phase: z.number().optional(),
  color: ColorSchema.default("#FF4500"),
  size: z.number().min(30).max(300).default(90),
}).strict();

export const ToranElementSchema = BaseElementSchema.extend({
  type: z.literal("toran"),
  style: z.enum(["marigold", "mango_leaves"]).default("marigold"),
  flowerColors: z.array(ColorSchema).default(["#FF8C00", "#FFD700", "#228B22"]),
  drapeHeight: z.number().min(10).max(300).default(80),
}).strict();

export const FlagWaveElementSchema = BaseElementSchema.extend({
  type: z.literal("flagWave"),
  colors: z.array(ColorSchema).default(["#FF9933", "#FFFFFF", "#128807"]),
  waveSpeed: z.number().default(2),
  waveAmplitude: z.number().default(15),
}).strict();

export const DiagonalPanelElementSchema = BaseElementSchema.extend({
  type: z.literal("diagonalPanel"),
  color: ColorSchema.optional().default("#780014"),
  fill: z.union([
    ColorSchema,
    z.object({ from: ColorSchema, to: ColorSchema, angle: z.number().optional() }).strict()
  ]).optional(),
  points: z.array(z.tuple([z.number(), z.number()])).optional(),
  edgeStripe: z.object({ color: ColorSchema, width: z.number().min(0) }).strict().optional(),
  angle: z.number().default(-12),
  panelWidth: z.number().min(10).default(1200),
  panelHeight: z.number().min(10).default(400),
  stripeColor: ColorSchema.optional(),
  stripeWidth: z.number().min(0).default(6),
}).strict();

export const RibbonElementSchema = BaseElementSchema.extend({
  type: z.literal("ribbon"),
  colors: z.array(ColorSchema).default(["#D4AF37", "#780014"]),
  ribbonHeight: z.number().min(5).default(80),
  width: CoordinateSchema.optional(),
  height: CoordinateSchema.optional(),
  angle: z.number().default(0),
}).strict();

export const ParticlesElementSchema = BaseElementSchema.extend({
  type: z.literal("particles"),
  particleType: z.enum(["snow", "petals", "rain", "dust"]).default("petals"),
  count: z.number().int().min(5).max(200).default(40),
  seed: z.number().default(12),
  speed: z.number().min(0.1).max(5).default(1),
  colors: z.array(ColorSchema).default(["#FFD700", "#FF69B4", "#FFFFFF"]),
}).strict();

export const LeafElementSchema = z.discriminatedUnion("type", [
  TextElementSchema,
  ShapeElementSchema,
  ImageElementSchema,
  CutoutPhotoElementSchema,
  ChipElementSchema,
  GradientBackgroundElementSchema,
  VideoElementSchema,
  AudioElementSchema,
  FireworksElementSchema,
  ConfettiElementSchema,
  SparklesElementSchema,
  MandalaElementSchema,
  DiyaRowElementSchema,
  LanternElementSchema,
  ToranElementSchema,
  FlagWaveElementSchema,
  DiagonalPanelElementSchema,
  RibbonElementSchema,
  ParticlesElementSchema,
]);

// Recursive schemas for Card and Group
export const CardElementSchema: z.ZodType<CardElement, z.ZodTypeDef, any> = BaseElementSchema.extend({
  type: z.literal("card"),
  backgroundColor: ColorSchema.optional(),
  fill: ColorSchema.optional(),
  backgroundGradient: z
    .object({
      type: z.enum(["linear", "radial"]).default("linear"),
      angle: z.number().default(90),
      stops: z.array(z.object({ offset: z.number().min(0).max(1), color: ColorSchema }).strict()).min(2),
    })
    .strict()
    .optional(),
  borderRadius: z.number().min(0).optional(),
  radius: z.number().min(0).optional(),
  border: z.object({ color: ColorSchema, width: z.number().min(0) }).strict().optional(),
  shadow: TextShadowSchema.optional(),
  padding: z.number().min(0).default(20),
  accentStripe: z.object({ color: ColorSchema, width: z.number().min(0) }).strict().optional(),
  elements: z.lazy(() => z.array(ReelElementSchema)).default([]),
}).strict();

export const GroupElementSchema: z.ZodType<GroupElement, z.ZodTypeDef, any> = BaseElementSchema.extend({
  type: z.literal("group"),
  elements: z.lazy(() => z.array(ReelElementSchema)).default([]),
}).strict();

export const ReelElementSchema: z.ZodType<any> = z.lazy(() =>
  z.union([LeafElementSchema, CardElementSchema, GroupElementSchema])
);

export type ReelElement =
  | z.infer<typeof LeafElementSchema>
  | CardElement
  | GroupElement;

// Scene Transition
export const SceneTransitionSchema = z.object({
  type: z.enum(["cut", "fade", "slideLeft", "slideRight", "wipe"]).default("cut"),
  duration: z.number().min(0).max(2).default(0.3),
}).strict();

// Scene
export const SceneSchema = z.object({
  id: z.string().min(1),
  start: z.number().min(0).optional(),
  end: z.number().min(0).optional(),
  duration: z.number().min(0.01).max(90).optional(),
  durationSeconds: z.union([z.number().min(0.01).max(90), z.literal("auto")]).optional(),
  startFromAudioPause: z.number().int().min(0).optional(),
  startFromAudioPauses: z.number().int().min(0).optional(),
  transition: SceneTransitionSchema.optional(),
  elements: z.array(ReelElementSchema).max(80).default([]),
}).strict();

export type Scene = z.infer<typeof SceneSchema>;

// Global Audio track
export const AudioTrackSchema = z.object({
  id: z.string().min(1),
  src: z.string().min(1),
  start: z.number().min(0).default(0),
  trimStart: z.number().min(0).default(0),
  trimEnd: z.number().min(0).optional(),
  volume: z.number().min(0).max(2).default(1),
  fadeInSeconds: z.number().min(0).default(0),
  fadeOutSeconds: z.number().min(0).default(0),
  pauses: z.array(z.object({ start: z.number(), end: z.number() }).strict()).optional(),
}).strict();

export type AudioTrack = z.infer<typeof AudioTrackSchema>;

// Font Definition
export const FontDefinitionSchema = z.object({
  family: z.string().refine((f) => (REGISTERED_FONT_FAMILIES as readonly string[]).includes(f), {
    message: `Font family must be one of: ${REGISTERED_FONT_FAMILIES.join(", ")}`,
  }),
  weight: z.union([z.number(), z.string()]).default(400),
  style: z.enum(["normal", "italic"]).default("normal"),
}).strict();

// Canvas
export const CanvasSchema = z.object({
  width: z.number().int().min(360).max(3840).default(1080),
  height: z.number().int().min(360).max(3840).default(1920),
  fps: z.number().int().min(15).max(60).default(30),
  background: ColorSchema.default("#0C1E7D"),
}).strict();

// Safe Zone
export const SafeZoneSchema = z.object({
  top: z.number().min(0).default(250),
  bottom: z.number().min(0).default(250),
  left: z.number().min(0).default(50),
  right: z.number().min(0).default(50),
}).strict();

// Output
export const OutputConfigSchema = z.object({
  format: z.literal("mp4").default("mp4"),
  quality: z.enum(["low", "medium", "high"]).default("high"),
  fadeInSeconds: z.number().min(0).default(0.25),
  fadeOutSeconds: z.number().min(0).default(0.35),
}).strict();

// Root Reel Spec
export const ReelSpecSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  meta: z
    .object({
      title: z.string().default("Untitled Reel"),
      language: z.string().optional(),
      description: z.string().optional(),
    })
    .strict()
    .default({ title: "Untitled Reel" }),
  canvas: CanvasSchema.default({
    width: 1080,
    height: 1920,
    fps: 30,
    background: "#0C1E7D",
  }),
  safeZone: SafeZoneSchema.default({
    top: 250,
    bottom: 250,
    left: 50,
    right: 50,
  }),
  fonts: z.array(FontDefinitionSchema).default([]),
  audio: z.array(AudioTrackSchema).default([]),
  assets: z
    .record(
      z.string(),
      z.object({
        type: z.enum(["image", "audio", "video", "font"]),
        src: z.string().min(1),
      }).strict()
    )
    .default({}),
  layers: z.array(ReelElementSchema).default([]),
  scenes: z.array(SceneSchema).min(1).max(30),
  transitions: z
    .object({
      default: SceneTransitionSchema.default({ type: "cut", duration: 0.3 }),
    })
    .strict()
    .default({ default: { type: "cut", duration: 0.3 } }),
  output: OutputConfigSchema.default({
    format: "mp4",
    quality: "high",
    fadeInSeconds: 0.25,
    fadeOutSeconds: 0.35,
  }),
  callbackUrl: z.string().url().optional(),
}).strict();

export type ReelSpec = z.infer<typeof ReelSpecSchema>;

// Pre-flight warning type
export interface PreflightWarning {
  elementId?: string;
  sceneId?: string;
  code: string;
  message: string;
}

// Format Zod errors for caller/LLM
export function formatZodErrors(error: z.ZodError): Array<{ path: string; message: string }> {
  const issues = error?.issues || (error as any)?.errors || [];
  return issues.map((e: any) => ({
    path: Array.isArray(e.path) ? e.path.join(".") : String(e.path || ""),
    message: e.message || "Invalid value",
  }));
}
