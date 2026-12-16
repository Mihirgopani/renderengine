declare module "ffprobe-static" {
  const content: { path: string };
  export default content;
}

declare module "*.ttf" {
  const content: string;
  export default content;
}

declare module "*.woff" {
  const content: string;
  export default content;
}

declare module "*.woff2" {
  const content: string;
  export default content;
}
