import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  FlatList, KeyboardAvoidingView, Platform, SafeAreaView, Alert,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { io, Socket } from 'socket.io-client';
import { SERVER_URL } from '../config';

interface Message {
  id: string;
  user: string;
  text: string;
}

type Phase = 'intro' | 'work' | 'break' | 'done';

const PHASE_CONFIG: Record<Phase, { label: string; color: string; prompt: string }> = {
  intro: {
    label: 'Intro',
    color: '#111',
    prompt: "Introduce yourself! What are you working on today?",
  },
  work: {
    label: 'Focus Time',
    color: '#059669',
    prompt: "Heads down — focus mode!",
  },
  break: {
    label: 'Break',
    color: '#d97706',
    prompt: "What did you complete? What's your plan for next session?",
  },
  done: {
    label: 'Session Complete',
    color: '#6b7280',
    prompt: "Great session! See you next time.",
  },
};

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export default function ChatScreen() {
  const { room, matchName, username, workMins, breakMins } = useLocalSearchParams<{
    room: string;
    matchName: string;
    username: string;
    workMins?: string;
    breakMins?: string;
  }>();

  const isPomodoroSession = !!workMins && !!breakMins;

  const phaseDurations: Record<Phase, number> = {
    intro: 5 * 60,
    work: (parseInt(workMins || '25')) * 60,
    break: (parseInt(breakMins || '10')) * 60,
    done: 0,
  };
  const phaseOrder: Phase[] = ['intro', 'work', 'break', 'done'];

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [phase, setPhase] = useState<Phase>('intro');
  const [secondsLeft, setSecondsLeft] = useState(phaseDurations['intro']);
  const [roomCount, setRoomCount] = useState(1);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [sessionStarted, setSessionStarted] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const listRef = useRef<FlatList>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const phaseRef = useRef<Phase>('intro');
  const sessionStartedRef = useRef(false);

  useEffect(() => {
    const socket = io(SERVER_URL, { transports: ['websocket'] });
    socketRef.current = socket;
    socket.emit('join', { name: username, room });

    socket.on('message', (data: { user: string; text: string }) => {
      setMessages(prev => [
        ...prev,
        { id: `${Date.now()}-${Math.random()}`, user: data.user, text: data.text },
      ]);
    });

    socket.on('room_count', ({ count }: { count: number }) => {
      setRoomCount(count);
      if (isPomodoroSession && count >= 2) {
        startCountdown();
      }
    });

    return () => {
      socket.emit('leave_room_event', { name: username, room });
      socket.disconnect();
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, []);

  const startCountdown = () => {
    if (countdownRef.current || sessionStartedRef.current) return;
    setCountdown(3);
    let c = 3;
    countdownRef.current = setInterval(() => {
      c -= 1;
      if (c <= 0) {
        clearInterval(countdownRef.current!);
        countdownRef.current = null;
        setCountdown(null);
        sessionStartedRef.current = true;
        setSessionStarted(true);
      } else {
        setCountdown(c);
      }
    }, 1000);
  };

  // Pomodoro timer — only runs after session started
  useEffect(() => {
    if (!isPomodoroSession || !sessionStarted || phase === 'done') return;
    intervalRef.current = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          advancePhase();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [phase, sessionStarted]);

  const advancePhase = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    const currentIndex = phaseOrder.indexOf(phaseRef.current);
    const nextPhase = phaseOrder[currentIndex + 1] ?? 'done';
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
    setSecondsLeft(phaseDurations[nextPhase]);

    const config = PHASE_CONFIG[nextPhase];
    const systemMsg = nextPhase === 'done'
      ? '✅ Session complete! Great work today.'
      : `${config.label} started — ${config.prompt}`;

    socketRef.current?.emit('send_message', {
      name: 'System',
      room,
      text: systemMsg,
    });
  };

  const sendMessage = () => {
    const text = input.trim();
    if (!text || !socketRef.current) return;
    socketRef.current.emit('send_message', { name: username, room, text });
    setInput('');
  };

  const isMe = (user: string) => user === username;
  const isSystem = (user: string) => user === 'System';
  const config = PHASE_CONFIG[phase];

  return (
    <SafeAreaView style={styles.container}>

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.back}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{matchName}</Text>
      </View>

      {/* Waiting / Countdown / Phase Banner */}
      {isPomodoroSession && !sessionStarted && countdown === null && (
        <View style={styles.waitingBanner}>
          <View>
            <Text style={styles.waitingTitle}>Waiting for others...</Text>
            <Text style={styles.waitingSubtitle}>
              {roomCount} / 2 people needed to start
            </Text>
          </View>
        </View>
      )}

      {isPomodoroSession && countdown !== null && (
        <View style={[styles.phaseBanner, { backgroundColor: '#111' }]}>
          <Text style={styles.countdownText}>Session starting in {countdown}...</Text>
        </View>
      )}

      {isPomodoroSession && sessionStarted && (
        <View style={[styles.phaseBanner, { backgroundColor: config.color }]}>
          <View style={styles.phaseLeft}>
            <View>
              <Text style={styles.phaseLabel}>{config.label}</Text>
              <Text style={styles.phasePrompt} numberOfLines={1}>{config.prompt}</Text>
            </View>
          </View>
          {phase !== 'done' && (
            <Text style={styles.phaseTimer}>{formatTime(secondsLeft)}</Text>
          )}
        </View>
      )}

      {/* Messages */}
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={item => item.id}
        style={styles.chatBox}
        contentContainerStyle={{ padding: 12 }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        renderItem={({ item }) => {
          if (isSystem(item.user)) {
            return (
              <View style={styles.systemRow}>
                <Text style={styles.systemText}>{item.text}</Text>
              </View>
            );
          }
          return (
            <View style={[styles.messageRow, isMe(item.user) && styles.messageRowMe]}>
              {!isMe(item.user) && <Text style={styles.sender}>{item.user}</Text>}
              <View style={[styles.bubble, isMe(item.user) && styles.bubbleMe]}>
                <Text style={[styles.bubbleText, isMe(item.user) && styles.bubbleTextMe]}>
                  {item.text}
                </Text>
              </View>
            </View>
          );
        }}
      />

      {/* Input */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder="Type a message..."
            onSubmitEditing={sendMessage}
            returnKeyType="send"
          />
          <TouchableOpacity style={styles.sendBtn} onPress={sendMessage}>
            <Text style={styles.sendText}>Send</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row', alignItems: 'center', padding: 16,
    borderBottomWidth: 1, borderColor: '#e5e7eb', gap: 12,
  },
  back: { color: '#111', fontSize: 15 },
  headerTitle: { fontSize: 22, fontFamily: 'Marseille', flex: 1 },
  waitingBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#f5f3ff', paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderColor: '#e5e7eb',
  },
  waitingEmoji: { fontSize: 24 },
  waitingTitle: { fontSize: 14, fontWeight: '700', color: '#111' },
  waitingSubtitle: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  countdownText: { color: '#fff', fontWeight: '800', fontSize: 18, flex: 1, textAlign: 'center' },
  phaseBanner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 10,
  },
  phaseLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  phaseLabel: { color: '#fff', fontWeight: '700', fontSize: 14 },
  phasePrompt: { color: 'rgba(255,255,255,0.8)', fontSize: 11, maxWidth: 200 },
  phaseTimer: { color: '#fff', fontWeight: '800', fontSize: 20, fontVariant: ['tabular-nums'] },
  chatBox: { flex: 1 },
  systemRow: { alignItems: 'center', marginVertical: 8 },
  systemText: { color: '#9ca3af', fontStyle: 'italic', fontSize: 13, textAlign: 'center' },
  messageRow: { marginBottom: 10, alignItems: 'flex-start' },
  messageRowMe: { alignItems: 'flex-end' },
  sender: { fontSize: 12, color: '#111', fontWeight: '600', marginBottom: 2, marginLeft: 4 },
  bubble: { backgroundColor: '#f3f4f6', borderRadius: 16, padding: 10, maxWidth: '80%' },
  bubbleMe: { backgroundColor: '#111' },
  bubbleText: { fontSize: 15, color: '#111' },
  bubbleTextMe: { color: '#fff' },
  inputRow: {
    flexDirection: 'row', padding: 12,
    borderTopWidth: 1, borderColor: '#e5e7eb', gap: 8,
  },
  input: {
    flex: 1, borderWidth: 1, borderColor: '#ddd',
    borderRadius: 8, padding: 10, fontSize: 15,
  },
  sendBtn: {
    backgroundColor: '#111', borderRadius: 8,
    paddingHorizontal: 16, justifyContent: 'center',
  },
  sendText: { color: '#fff', fontWeight: '600' },
});
