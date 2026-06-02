import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ActivityIndicator, Image,
} from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SERVER_URL } from '../config';

export default function JoinScreen() {
  const [loading, setLoading] = useState(false);

  const join = async () => {
    setLoading(true);
    try {
      const name = await AsyncStorage.getItem('username');
      await fetch(`${SERVER_URL}/api/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      router.replace('/dashboard');
    } catch {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Image source={require('../assets/images/logo.png')} style={styles.logo} />
      <Text style={styles.title}>Huddle</Text>
      <Text style={styles.subtitle}>
        Join the study room to connect anonymously with others and start a focused session together.
      </Text>

      <View style={styles.infoBox}>
        <Text style={styles.infoItem}>Stay anonymous until you connect</Text>
        <Text style={styles.infoItem}>Pomodoro-style study sessions</Text>
        <Text style={styles.infoItem}>Discuss and plan each session</Text>
      </View>

      <TouchableOpacity style={styles.button} onPress={join} disabled={loading}>
        {loading
          ? <ActivityIndicator color="#fff" />
          : <Text style={styles.buttonText}>Join Study Room</Text>}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center', padding: 32,
  },
  logo: { width: 150, height: 150, resizeMode: 'contain', marginBottom: 8 },
  title: { fontSize: 48, fontFamily: 'Marseille', color: '#111', marginBottom: 10 },
  subtitle: {
    fontSize: 15, color: '#6b7280', textAlign: 'center',
    lineHeight: 22, marginBottom: 32,
  },
  infoBox: {
    backgroundColor: '#f5f3ff', borderRadius: 12,
    padding: 20, width: '100%', marginBottom: 32, gap: 12,
  },
  infoItem: { fontSize: 14, color: '#111', fontWeight: '500' },
  button: {
    backgroundColor: '#111', borderRadius: 12,
    padding: 16, width: '100%', alignItems: 'center',
  },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
