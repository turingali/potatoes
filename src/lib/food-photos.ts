import { useState } from 'react';

import { describeError } from '@/api/client';
import { createMeal } from '@/api/generated/endpoints';
import { showAlert } from '@/components/dialog';
import { track } from '@/lib/analytics';
import { defaultEatenAt, FOOD_PHOTO_NAME, mealTypeForTime } from '@/lib/meals';
import { startPhotoUpload } from '@/lib/photo-uploads';
import { pickFoodPhotos } from '@/lib/photos';
import { MEALS_LIST_KEY, queryClient } from '@/lib/query-client';

/**
 * Adds photos to a day without the meal form. Each photo is saved as its own meal with no food or
 * calories; opening it later lets the person fill those in.
 */
export function useAddFoodPhotos(day: Date) {
  const [adding, setAdding] = useState(false);

  const add = async (source: 'camera' | 'library') => {
    setAdding(true);
    let saved = 0;
    try {
      const photos = await pickFoodPhotos(source);
      const mealType = mealTypeForTime(new Date());
      for (const photo of photos) {
        const meal = await createMeal({
          name: FOOD_PHOTO_NAME,
          mealType,
          eatenAt: defaultEatenAt(day, mealType).toISOString(),
          items: [{ name: FOOD_PHOTO_NAME, amount: 1, unit: 'serving' }],
        });
        startPhotoUpload(meal.id, meal.name, photo);
        saved += 1;
      }
    } catch (e) {
      showAlert(saved > 0 ? 'Some photos weren’t added' : 'Couldn’t add the photo', describeError(e));
    } finally {
      if (saved > 0) {
        track('food_photos_added', { count: saved, source });
        await queryClient.invalidateQueries({ queryKey: MEALS_LIST_KEY });
      }
      setAdding(false);
    }
  };

  return { adding, add };
}
