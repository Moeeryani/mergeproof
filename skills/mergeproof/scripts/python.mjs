export const pythonCommand = (platform = process.platform) =>
  platform === "win32" ? "python" : "python3";
