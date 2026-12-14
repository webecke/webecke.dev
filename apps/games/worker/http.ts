/** The Worker's JSON answers, for every game's API. Never cached: each is for one person, now. */

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

/** An error the page shows as it is. */
export const fail = (error: string, status: number) => json({ error }, status);

/** A request that's wrong and won't be right if sent again. */
export const bad = (error: string) => fail(error, 400);
