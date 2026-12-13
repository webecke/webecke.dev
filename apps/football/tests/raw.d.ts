// Vite (and so Vitest) imports a file's text with `?raw`.
declare module '*?raw' {
  const text: string;
  export default text;
}
