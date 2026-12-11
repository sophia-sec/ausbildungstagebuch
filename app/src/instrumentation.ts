export async function register() {
  // Der Node-Teil wird nur in der Node-Laufzeit geladen (Edge kennt kein "fs").
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { registerNode } = await import("./instrumentation.node");
    await registerNode();
  }
}
