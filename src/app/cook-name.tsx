import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { describeError } from '@/api/client';
import { setUsername } from '@/api/generated/endpoints';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { CookBadge } from '@/components/cook-badge';
import { SheetFrame } from '@/components/sheet-frame';
import { TextField } from '@/components/text-field';
import { spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { useRouter } from '@/lib/navigation';
import { queryClient, TAVERN_KEY } from '@/lib/query-client';
import { useSession } from '@/lib/session';
import { cookNameError } from '@/lib/tavern';

/** Choose or change the cook name shown in the Tavern. */
export default function CookNameScreen() {
  const router = useRouter();
  const { state, setUser } = useSession();
  const current = state.status === 'signedIn' ? state.user.username : null;
  const [value, setValue] = useState(current ?? '');
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const normalized = value.trim().replace(/^@/, '').toLowerCase();
  const error = cookNameError(value);
  const shownError = serverError ?? (touched ? error : undefined);

  const save = async () => {
    setTouched(true);
    if (error) return;
    setSaving(true);
    setServerError(null);
    try {
      const user = await setUsername({ username: normalized });
      track('cook_name_changed');
      await setUser(user);
      void queryClient.invalidateQueries({ queryKey: TAVERN_KEY });
      router.back();
    } catch (e) {
      setServerError(describeError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetFrame
      title={current ? 'Change cook name' : 'Choose a cook name'}
      footer={
        <Button
          label="Save cook name"
          onPress={save}
          loading={saving}
          disabled={normalized === current}
        />
      }>
      <AppText variant="body" color="textSecondary">
        This is how you appear in the Tavern. Your real name, email and account photo stay private.
      </AppText>
      <View style={styles.name}>
        <TextField
          label="Cook name"
          value={value}
          onChangeText={(t) => {
            setValue(t);
            setServerError(null);
          }}
          onBlur={() => setTouched(true)}
          error={shownError}
          placeholder="e.g. banana_baker"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          maxLength={21}
          returnKeyType="done"
          onSubmitEditing={save}
        />
        <AppText variant="caption" color="textTertiary">
          3–20 letters, numbers or underscores, starting with a letter.
        </AppText>
      </View>
      {normalized && !error ? (
        <View style={styles.preview}>
          <CookBadge username={normalized} pictureUrl={state.status === 'signedIn' ? state.user.pictureUrl : null} size={28} />
          <AppText variant="label">@{normalized}</AppText>
        </View>
      ) : null}
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  name: {
    gap: spacing.sm,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
