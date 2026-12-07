import { useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

interface Item {
  title: string;
  done: boolean;
}

export default function Root() {
  const [user, setUser] = useState<string | null>(null);
  return (
    <SafeAreaView style={styles.screen}>
      {user === null ? (
        <SignIn onSignIn={setUser} />
      ) : (
        <Checklist
          user={user}
          onSignOut={() => {
            setUser(null);
          }}
        />
      )}
    </SafeAreaView>
  );
}

function SignIn({ onSignIn }: { onSignIn: (email: string) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const signIn = () => {
    setChecking(true);
    setTimeout(() => {
      setChecking(false);
      if (password === 'correct horse') {
        setError(null);
        onSignIn(email);
      } else {
        setError('Wrong email or password');
      }
    }, 800);
  };

  return (
    <View style={styles.column}>
      <Text style={styles.title}>Sign in</Text>
      <TextInput
        testID='email'
        style={styles.input}
        placeholder='Email'
        autoCapitalize='none'
        keyboardType='email-address'
        value={email}
        onChangeText={setEmail}
      />
      <TextInput
        testID='password'
        style={styles.input}
        placeholder='Password'
        secureTextEntry
        value={password}
        onChangeText={setPassword}
      />
      {error !== null && (
        <Text testID='error' style={styles.error}>
          {error}
        </Text>
      )}
      <Pressable
        testID='sign-in'
        accessibilityRole='button'
        disabled={email === '' || password === '' || checking}
        onPress={signIn}
        style={styles.button}
      >
        <Text style={styles.buttonText}>
          {checking ? 'Signing in…' : 'Sign in'}
        </Text>
      </Pressable>
    </View>
  );
}

function Checklist({
  user,
  onSignOut,
}: {
  user: string;
  onSignOut: () => void;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [draft, setDraft] = useState('');

  const add = () => {
    setItems([...items, { title: draft.trim(), done: false }]);
    setDraft('');
  };
  const toggle = (index: number) => {
    setItems(
      items.map((item, i) =>
        i === index ? { ...item, done: !item.done } : item,
      ),
    );
  };

  return (
    <View style={styles.column}>
      <View style={styles.row}>
        <Text style={styles.title}>Hi, {user}</Text>
        <Pressable
          testID='sign-out'
          accessibilityRole='button'
          onPress={onSignOut}
        >
          <Text style={styles.link}>Sign out</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        <TextInput
          testID='new-item'
          style={[styles.input, styles.grow]}
          placeholder='New item'
          value={draft}
          onChangeText={setDraft}
        />
        <Pressable
          testID='add'
          accessibilityRole='button'
          disabled={draft.trim() === ''}
          onPress={add}
          style={styles.button}
        >
          <Text style={styles.buttonText}>Add</Text>
        </Pressable>
      </View>
      {items.map((item, index) => (
        <Pressable
          key={`${item.title}-${String(index)}`}
          testID={`item-${item.title}`}
          accessibilityRole='button'
          onPress={() => {
            toggle(index);
          }}
        >
          <Text style={styles.item}>
            {(item.done ? '✓ ' : '○ ') + item.title}
          </Text>
        </Pressable>
      ))}
      <Text testID='summary'>
        {items.filter(i => i.done).length} of {items.length} done
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  column: { padding: 16, gap: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  grow: { flex: 1 },
  title: { fontSize: 22, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: '#bbb',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  button: {
    backgroundColor: '#3E63DD',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '600' },
  link: { color: '#3E63DD', fontSize: 16 },
  error: { color: '#E5484D' },
  item: { paddingVertical: 12, fontSize: 16 },
});
