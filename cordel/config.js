/* Valores públicos por diseño: el servidor solo acepta las funciones cordel_* y guarda datos cifrados. */
export const SUPABASE = 'https://uomjdvqhdnfpgaprzsra.supabase.co';
export const LLAVE = 'sb_publishable_-cU2-kyYDaLloCvWf2x-Fw_ycf4RanI';
export const VAPID = 'BKBKnWRNYT4on-uIaELj8jxoBRVskwkooRixCA6VK47liJQ4z7vcBBeqSroswgAF3coDxERGgW7tI6Uk7NyUono';
export async function rpc(nombre, datos, opciones = {}) {
  const r = await fetch(`${SUPABASE}/rest/v1/rpc/${nombre}`, { method: 'POST', headers: { apikey: LLAVE, 'content-type': 'application/json' }, body: JSON.stringify(datos), signal: AbortSignal.timeout(25000), ...opciones });
  if (!r.ok) throw new Error('El servidor respondió ' + r.status);
  return r.json();
}
