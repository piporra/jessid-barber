// Estado de la licencia de uso (solo lectura). Se cambia directamente en la base de datos.
import { q, responder, mensajeError } from './_lib.js';

export default async function handler(req, res) {
  try {
    const filas = await q(`select coalesce(json_agg(l), '[]'::json) as j from (
      select estado, prueba_hasta::text as prueba_hasta, contacto, contacto_whatsapp, bloquear_al_vencer from licencia where id = 1) l`);
    return responder(res, 200, { data: filas[0].j[0] || { estado: 'activa' } });
  } catch (e) {
    // Si la tabla no existe o hay un problema, la app sigue funcionando como activa
    return responder(res, 200, { data: { estado: 'activa' }, aviso: mensajeError(e) });
  }
}
