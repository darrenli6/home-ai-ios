import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BeforeAfter } from '@/components/before-after';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { SAMPLE_LIVING } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import { STYLE_IMAGES } from '@/lib/style-images';
import { C } from '@/lib/theme';

const HERO_AFTER = STYLE_IMAGES.modern;

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [webError, setWebError] = useState('');
  const { from, error } = useLocalSearchParams<{ from?: string; error?: string }>();
  const googleError = from === 'google' && typeof error === 'string' ? error : undefined;
  const showWebError = webError || (googleError === 'account_not_linked'
    ? 'Sign in with your email and password, then connect Google from Profile.'
    : googleError ? `Google sign-in failed (${googleError}). Try again or continue with email.` : '');

  async function signInWithGoogle() {
    setBusy(true);
    setWebError('');
    const web = Platform.OS === 'web';
    try {
      const result = await authClient.signIn.social({
        provider: 'google',
        callbackURL: '/',
        errorCallbackURL: web ? '/welcome?from=google' : '/',
      });
      if (result.error) {
        const message = result.error.message ?? 'Google sign-in failed. Try again.';
        if (web) setWebError(message);
        else Alert.alert('Sign in failed', message);
      } else if (!web && !(await authClient.getSession()).data) {
        Alert.alert(
          "Google sign-in didn't finish",
          'If you already created an account with this email and a password, sign in with email instead.',
        );
      }
    } catch (e) {
      if (web) setWebError('Google sign-in failed. Try again.');
      else if ((e as { code?: string }).code !== 'ERR_REQUEST_CANCELED') Alert.alert('Sign in failed', 'Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="flex-1 bg-bg">
      <View style={{ height: '60%' }}>
        <BeforeAfter before={SAMPLE_LIVING} after={HERO_AFTER} autoPlay rounded={false} labels={false} />
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: '50%',
            backgroundImage: `linear-gradient(to bottom, transparent, ${C.bg})`,
          }}
        />
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, top: 0, height: insets.top + 90, backgroundImage: 'linear-gradient(to bottom, rgba(10,8,6,0.7), transparent)' }}
        />
        <View
          pointerEvents="none"
          className="absolute left-6 flex-row items-center gap-2.5"
          style={{ top: insets.top + 12 }}>
          <View className="h-9 w-9 items-center justify-center rounded-xl bg-black/40">
            <Icon name={{ ios: 'house', android: 'home' }} size={18} color={C.accent} />
          </View>
          <View>
            <Text className="text-base font-semibold text-cream">Restyle</Text>
            <Text className="text-xs font-medium uppercase tracking-[2px] text-cream/70">AI Interiors</Text>
          </View>
        </View>
      </View>

      <View className="-mt-10 flex-1 justify-end gap-3 px-6" style={{ paddingBottom: insets.bottom + 12 }}>
        <Text className="mb-4 text-[50px] font-semibold leading-[56px] tracking-tight text-cream">
          Your room,{'\n'}beautifully{'\n'}reimagined
        </Text>

        <Button
          variant="secondary"
          title="Continue with Google"
          icon={<Image source={require('@/assets/images/google-g.png')} style={{ width: 22, height: 22 }} />}
          loading={busy}
          disabled={busy}
          onPress={signInWithGoogle}
        />
        {!!showWebError && (
          <Text accessibilityRole="alert" className="text-sm text-danger">{showWebError}</Text>
        )}
        <Button
          title="Continue with email"
          icon={<Icon name={{ ios: 'envelope.fill', android: 'mail' }} size={22} color={C.accentInk} />}
          arrow
          disabled={busy}
          onPress={() => router.push('/sign-in')}
        />

        <Text className="mt-1 text-center text-xs leading-5 text-faint">
          By continuing you agree to our Terms and Privacy Policy.
        </Text>
      </View>
    </View>
  );
}
