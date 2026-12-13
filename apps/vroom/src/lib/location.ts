/** Where the phone is, for knowing which gas station you're at. GPS works with no signal. */
export interface Here {
  lat: number;
  lng: number;
}

export type Located = { ok: true; here: Here } | { ok: false; reason: 'denied' | 'unavailable' };

export function locate(timeoutMs = 10_000): Promise<Located> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve({ ok: false, reason: 'unavailable' });
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ ok: true, here: { lat: p.coords.latitude, lng: p.coords.longitude } }),
      (err) => resolve({ ok: false, reason: err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}
