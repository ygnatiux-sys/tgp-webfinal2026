import { handleAlexaFeed } from '../../_shared/alexaFeed.js';

export async function onRequestGet({ env }) {
  return handleAlexaFeed({ env, lang: 'pt' });
}
