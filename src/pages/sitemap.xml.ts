import blueprints from '../data/blueprints.json';
import { memberPolicyEffectiveDate } from '../lib/halo-member-policies.mjs';

export function GET() {
  const paths = ['/', '/method/', '/book/', '/how-it-works/', '/share/', ...blueprints.map(({id}) => `/blueprints/${id}/`)];
  if (memberPolicyEffectiveDate(import.meta.env)) paths.push('/terms/', '/privacy/');
  const urls = paths.map(path => `<url><loc>https://thehalomethod.co${path}</loc></url>`).join('');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, {headers:{'Content-Type':'application/xml; charset=utf-8'}});
}
