/**
 * Copies the ingredient pictures and the words that pick them to the server, for shared recipe
 * pages. Run it after changing either: node scripts/make-share-art.ts
 */
import { writeFileSync } from 'node:fs';

import { shareArt } from '../src/lib/share-art.ts';

writeFileSync(new URL('../backend/internal/api/share_page/foods.json', import.meta.url), shareArt());
