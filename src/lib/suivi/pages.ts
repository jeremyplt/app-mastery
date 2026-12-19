// Supabase rend au plus 1 000 lignes par requête : on lit page par page.
type Page = PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;
export async function toutLire<T>(page: (de: number, a: number) => Page): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    const { data, error } = await page(out.length, out.length + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if ((data ?? []).length < 1000) return out;
  }
}
