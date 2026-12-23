import { renderEntidadPage } from '../../_shared/entidadRenderer.js';

export async function onRequestGet({ params, request, env }) {
  return renderEntidadPage({ params, request, env, lang: 'en' });
}
