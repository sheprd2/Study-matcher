import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Alert, KeyboardAvoidingView, Platform, ScrollView, Image,
} from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SERVER_URL } from '../config';

export default function LoginScreen() {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAuth = async (isSignup: boolean) => {
    if (!name.trim() || !password.trim()) {
      Alert.alert('Error', 'Please enter a username and password');
      return;
    }
    setLoading(true);
    try {
      const endpoint = isSignup ? '/api/signup' : '/api/login';
      const url = `${SERVER_URL}${endpoint}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({ name: name.trim(), password }),
      });
      const text = await res.text();
      if (!res.ok) {
        Alert.alert('Error', `Status ${res.status}\n${text.slice(0, 200)}`);
        return;
      }
      const data = JSON.parse(text);
      if (data.success) {
        await AsyncStorage.setItem('username', data.name);
        router.replace('/join');
      } else {
        Alert.alert('Error', data.error || 'Something went wrong');
      }
    } catch (e: any) {
      Alert.alert('Cannot connect', e.message || 'Make sure the server is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.inner}>
        <Image source={require('../assets/images/logo.png')} style={styles.logo} />
        <Text style={styles.title}>Huddle</Text>
        <Text style={styles.subtitle}>Connect and study with people around you.</Text>

        <View style={styles.card}>
          <TextInput
            style={styles.input}
            placeholder="Username"
            value={name}
            onChangeText={setName}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
          <TouchableOpacity
            style={styles.button}
            onPress={() => handleAuth(true)}
            disabled={loading}>
            <Text style={styles.buttonText}>{loading ? 'Loading...' : 'Sign Up'}</Text>
          </TouchableOpacity>
          <View style={styles.divider}>
            <Text style={styles.dividerText}>— already have an account? —</Text>
          </View>
          <TouchableOpacity
            style={[styles.button, styles.secondaryButton]}
            onPress={() => handleAuth(false)}
            disabled={loading}>
            <Text style={[styles.buttonText, styles.secondaryText]}>Log In</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  inner: { padding: 24, paddingTop: 60 },
  logo: { width: 140, height: 140, resizeMode: 'contain', alignSelf: 'center', marginBottom: 8 },
  title: { fontSize: 40, fontFamily: 'Marseille', color: '#111', marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 15, color: '#6b7280', marginBottom: 32, textAlign: 'center' },
  card: {
    backgroundColor: '#f9fafb', borderRadius: 12,
    padding: 20, borderWidth: 1, borderColor: '#e5e7eb',
  },
  input: {
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#ddd',
    borderRadius: 8, padding: 12, marginBottom: 12, fontSize: 15,
  },
  button: {
    backgroundColor: '#111', borderRadius: 8,
    padding: 14, alignItems: 'center', marginBottom: 8,
  },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  secondaryButton: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#111' },
  secondaryText: { color: '#111' },
  divider: { alignItems: 'center', marginVertical: 12 },
  dividerText: { color: '#9ca3af', fontSize: 13 },
});
