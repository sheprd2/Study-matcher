import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  RefreshControl, Modal, TextInput, Alert, ActivityIndicator,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SERVER_URL } from '../config';

interface Pod {
  id: number;
  name: string;
  capacity: number;
  count: number;
  is_member: boolean;
  is_full: boolean;
  members: string[];
}

export default function DashboardScreen() {
  const [username, setUsername] = useState('');
  const [pods, setPods] = useState<Pod[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);

  // Create pod modal
  const [createVisible, setCreateVisible] = useState(false);
  const [podName, setPodName] = useState('');
  const [podCapacity, setPodCapacity] = useState('4');
  const [creating, setCreating] = useState(false);

  // Session setup modal
  const [sessionPod, setSessionPod] = useState<Pod | null>(null);
  const [workMins, setWorkMins] = useState('25');
  const [breakMins, setBreakMins] = useState('10');

  useEffect(() => {
    AsyncStorage.getItem('username').then(name => {
      if (!name) { router.replace('/'); return; }
      setUsername(name);
      fetchPods(name);
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (username) fetchPods(username);
    }, [username])
  );

  const fetchPods = async (name: string) => {
    try {
      const res = await fetch(`${SERVER_URL}/api/pods?name=${encodeURIComponent(name)}`);
      const data = await res.json();
      if (data.pods) setPods(data.pods);
    } catch {}
    setLoading(false);
    setRefreshing(false);
  };

  const createPod = async () => {
    if (!podName.trim()) { Alert.alert('Enter a pod name'); return; }
    const cap = parseInt(podCapacity);
    if (isNaN(cap) || cap < 2 || cap > 10) { Alert.alert('Capacity must be between 2 and 10'); return; }
    setCreating(true);
    try {
      await fetch(`${SERVER_URL}/api/pods`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: podName.trim(), creator: username, capacity: cap }),
      });
      setCreateVisible(false);
      setPodName('');
      setPodCapacity('4');
      fetchPods(username);
    } catch { Alert.alert('Error creating pod'); }
    setCreating(false);
  };

  const joinPod = async (pod: Pod) => {
    await fetch(`${SERVER_URL}/api/pods/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pod_id: pod.id, name: username }),
    });
    fetchPods(username);
  };

  const leavePod = async (pod: Pod) => {
    Alert.alert('Leave Pod', `Leave "${pod.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave', style: 'destructive', onPress: async () => {
          await fetch(`${SERVER_URL}/api/pods/leave`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pod_id: pod.id, name: username }),
          });
          fetchPods(username);
        }
      },
    ]);
  };

  const startSession = () => {
    if (!sessionPod) return;
    const w = parseInt(workMins);
    const b = parseInt(breakMins);
    if (isNaN(w) || w <= 0 || isNaN(b) || b <= 0) { Alert.alert('Enter valid durations'); return; }
    setSessionPod(null);
    router.push({
      pathname: '/chat',
      params: {
        room: `pod_${sessionPod.id}`,
        matchName: sessionPod.name,
        username,
        workMins: String(w),
        breakMins: String(b),
      },
    });
  };

  const logout = async () => {
    await fetch(`${SERVER_URL}/api/leave`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: username }),
    });
    await AsyncStorage.removeItem('username');
    router.replace('/');
  };

  const myPods = pods.filter(p => p.is_member);
  const openPods = pods.filter(p => !p.is_member);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.inner}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchPods(username); }} />}>

      <View style={styles.topbar}>
        <Text style={styles.title}>Huddle</Text>
        <TouchableOpacity onPress={logout}>
          <Text style={styles.leaveText}>Leave</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.welcome}>Hey <Text style={styles.bold}>{username}</Text></Text>

      <TouchableOpacity style={styles.createBtn} onPress={() => setCreateVisible(true)}>
        <Text style={styles.createBtnText}>Create Study Pod</Text>
      </TouchableOpacity>

      {/* My Pods */}
      {myPods.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Your Pods</Text>
          {myPods.map(pod => (
            <View key={pod.id} style={styles.podCard}>
              <View style={styles.podHeader}>
                <Text style={styles.podName}>{pod.name}</Text>
                <Text style={styles.podSpots}>{pod.count}/{pod.capacity}</Text>
              </View>
              <Text style={styles.podMembers}>
                Members: {pod.members.join(', ')}
              </Text>
              <View style={styles.podActions}>
                <TouchableOpacity
                  style={styles.studyBtn}
                  onPress={() => setSessionPod(pod)}>
                  <Text style={styles.studyBtnText}>Study Session</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.enterBtn}
                  onPress={() => router.push({
                    pathname: '/chat',
                    params: { room: `pod_${pod.id}`, matchName: pod.name, username },
                  })}>
                  <Text style={styles.enterBtnText}>Chat</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => leavePod(pod)}>
                  <Text style={styles.leaveSmall}>Leave</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Open Pods */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Open Pods</Text>
        {loading ? (
          <ActivityIndicator color="#111" style={{ marginTop: 16 }} />
        ) : openPods.length === 0 ? (
          <Text style={styles.emptyText}>No open pods right now. Create one!</Text>
        ) : (
          openPods.map(pod => (
            <View key={pod.id} style={styles.podCard}>
              <View style={styles.podHeader}>
                <Text style={styles.podName}>{pod.name}</Text>
                <View style={[styles.spotsBadge, pod.is_full && styles.spotsBadgeFull]}>
                  <Text style={styles.spotsBadgeText}>
                    {pod.is_full ? 'Full' : `${pod.count}/${pod.capacity} spots`}
                  </Text>
                </View>
              </View>
              {!pod.is_full && (
                <TouchableOpacity style={styles.joinBtn} onPress={() => joinPod(pod)}>
                  <Text style={styles.joinBtnText}>Join Pod</Text>
                </TouchableOpacity>
              )}
            </View>
          ))
        )}
      </View>

      {/* Create Pod Modal */}
      <Modal visible={createVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Create Study Pod</Text>

            <Text style={styles.modalLabel}>Pod name</Text>
            <TextInput
              style={styles.modalInput}
              value={podName}
              onChangeText={setPodName}
              placeholder="e.g. Physics Exam Prep"
              autoFocus
            />

            <Text style={styles.modalLabel}>Number of spots (2–10)</Text>
            <TextInput
              style={styles.modalInput}
              value={podCapacity}
              onChangeText={setPodCapacity}
              keyboardType="numeric"
              placeholder="4"
            />

            <TouchableOpacity style={styles.startBtn} onPress={createPod} disabled={creating}>
              {creating
                ? <ActivityIndicator color="#fff" />
                : <Text style={styles.startBtnText}>Create Pod</Text>}
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setCreateVisible(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Session Setup Modal */}
      <Modal visible={!!sessionPod} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Study Session</Text>
            <Text style={styles.modalSubtitle}>{sessionPod?.name}</Text>

            <Text style={styles.modalLabel}>Work duration (minutes)</Text>
            <TextInput
              style={styles.modalInput}
              value={workMins}
              onChangeText={setWorkMins}
              keyboardType="numeric"
              placeholder="25"
            />

            <Text style={styles.modalLabel}>Break duration (minutes)</Text>
            <TextInput
              style={styles.modalInput}
              value={breakMins}
              onChangeText={setBreakMins}
              keyboardType="numeric"
              placeholder="10"
            />

            <Text style={styles.sessionNote}>
              Starts with a 5-min intro → focus time → break to discuss progress
            </Text>

            <TouchableOpacity style={styles.startBtn} onPress={startSession}>
              <Text style={styles.startBtnText}>Start Session</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setSessionPod(null)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  inner: { padding: 20, paddingTop: 60, paddingBottom: 40 },
  topbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  title: { fontSize: 34, fontFamily: 'Marseille', color: '#111' },
  leaveText: { color: '#ef4444', fontSize: 14, fontWeight: '600' },
  welcome: { fontSize: 14, color: '#6b7280', marginBottom: 20 },
  bold: { fontWeight: 'bold', color: '#111' },
  createBtn: {
    backgroundColor: '#111', borderRadius: 12,
    padding: 14, alignItems: 'center', marginBottom: 28,
  },
  createBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  section: { marginBottom: 28 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#111', marginBottom: 12 },
  podCard: {
    borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 12,
    padding: 16, marginBottom: 12, backgroundColor: '#fafafa',
  },
  podHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  podName: { fontSize: 16, fontWeight: '700', color: '#111', flex: 1 },
  podSpots: { fontSize: 13, color: '#6b7280', fontWeight: '600' },
  podMembers: { fontSize: 12, color: '#6b7280', marginBottom: 12 },
  podActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  studyBtn: {
    backgroundColor: '#111', borderRadius: 8,
    paddingHorizontal: 12, paddingVertical: 7,
  },
  studyBtnText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  enterBtn: {
    backgroundColor: '#ede9fe', borderRadius: 8,
    paddingHorizontal: 12, paddingVertical: 7,
  },
  enterBtnText: { color: '#111', fontWeight: '600', fontSize: 12 },
  leaveSmall: { color: '#ef4444', fontSize: 12, fontWeight: '600' },
  spotsBadge: {
    backgroundColor: '#d1fae5', borderRadius: 20,
    paddingHorizontal: 10, paddingVertical: 3,
  },
  spotsBadgeFull: { backgroundColor: '#fee2e2' },
  spotsBadgeText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  joinBtn: {
    backgroundColor: '#111', borderRadius: 8,
    padding: 10, alignItems: 'center', marginTop: 8,
  },
  joinBtnText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  emptyText: { color: '#9ca3af', fontSize: 14 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: '#fff', borderTopLeftRadius: 24,
    borderTopRightRadius: 24, padding: 24,
  },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#111', marginBottom: 2 },
  modalSubtitle: { fontSize: 13, color: '#6b7280', marginBottom: 20 },
  modalLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  modalInput: {
    borderWidth: 1, borderColor: '#ddd', borderRadius: 8,
    padding: 12, fontSize: 15, marginBottom: 16,
  },
  sessionNote: {
    fontSize: 12, color: '#6b7280', backgroundColor: '#f5f3ff',
    borderRadius: 8, padding: 12, marginBottom: 20, lineHeight: 18,
  },
  startBtn: {
    backgroundColor: '#111', borderRadius: 10,
    padding: 14, alignItems: 'center', marginBottom: 8,
  },
  startBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  cancelBtn: { padding: 12, alignItems: 'center' },
  cancelText: { color: '#9ca3af', fontWeight: '600' },
});
