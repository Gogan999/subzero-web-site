import type { ImageMetadata } from 'astro';
import { getCollection } from 'astro:content';

/** Logo sizes, biggest first. */
const sizes = ['xl', 'lg', 'md', 'sm', 'xs'] as const;

// Sponsor logos: drop files into src/assets/sponsors/ and reference them by file name.
const logos = import.meta.glob<{ default: ImageMetadata }>('/src/assets/sponsors/*.{png,jpg,jpeg,webp,svg}', {
  eager: true,
});

export async function getSponsors(status: 'current' | 'past' = 'current') {
  const all = await getCollection('sponsors', ({ data }) => data.status === status);
  return all.map((s) => {
    const logo = s.data.logo ? logos[`/src/assets/sponsors/${s.data.logo}`]?.default : undefined;
    // What dark mode shows: undefined (the logo in white), 'color', or a second file.
    const dark: ImageMetadata | 'color' | undefined =
      s.data.dark === 'color' ? 'color' : logos[`/src/assets/sponsors/${s.data.dark}`]?.default;
    if (s.data.dark && !dark) throw new Error(`sponsors.yaml: "${s.data.dark}" is not in src/assets/sponsors/`);
    const display = logo ? (s.data.display ?? 'logo') : 'name';
    return {
      id: s.id,
      ...s.data,
      logo,
      dark,
      display,
    };
  });
}

export type Sponsor = Awaited<ReturnType<typeof getSponsors>>[number];

/** Current sponsors, biggest logos first. */
export async function getSponsorWall() {
  const sponsors = await getSponsors('current');
  return sponsors.sort((a, b) => sizes.indexOf(a.size) - sizes.indexOf(b.size));
}
