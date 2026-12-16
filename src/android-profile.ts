import { dohUrl, generateDnsStamp, requireHost } from './uiHost';
import { generateSetupPage } from './setup';

export { generateDnsStamp };

export function generateAndroidConfig(domain: string) {
  const url = dohUrl(domain);
  return {
    name: 'UnfilteredHub DoH',
    description: 'DNS over HTTPS with domain filtering',
    doh: { url, method: 'GET' },
    stamps: { filtered: generateDnsStamp(domain) },
    features: { adblock: true, cache: true },
    apps: {
      intra: { name: 'Intra', config: url },
      nebulo: { name: 'Nebulo', config: url },
      personalDnsFilter: { name: 'personalDNSfilter', config: url },
    },
  };
}

export function generateAndroidGuide(domain: string, lang: 'tr' | 'en' = 'tr') {
  const host = requireHost(domain);
  return generateSetupPage(lang, host, new URLSearchParams({ domain: host, device: 'android' }));
}
