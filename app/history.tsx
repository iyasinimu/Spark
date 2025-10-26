import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '../lib/supabase';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#A8FBD3',
    padding: 16,
    paddingTop: 40,
  },
  centerContent: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#333333',
  },
  scrollView: {
    flex: 1,
  },
  listContainer: {
    marginTop: 8,
  },
  sessionCard: {
    backgroundColor: '#f8f8f8',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  codeText: {
    fontWeight: '700',
    fontSize: 16,
    color: '#222222',
  },
  metaText: {
    fontSize: 14,
    color: '#555555',
  },
  timestampText: {
    fontSize: 12,
    color: '#888888',
    marginTop: 4,
  },
  refreshButton: {
    backgroundColor: '#4FB7B3',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignSelf: 'flex-end',
    marginTop: 8,
  },
  refreshButtonText: {
    color: '#ffffff',
    fontWeight: '600',
  },
  noHistoryText: {
    fontSize: 14,
    color: '#777777',
  },
});

interface SessionHistory {
  code: string;
  start_time: string;
  question_set_id: number | null;
  subject?: string;
  topic?: string;
}

export default function HistoryPage() {
  const [historyData, setHistoryData] = useState<SessionHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchHistory = async (isRefreshing = false) => {
    try {
      if (isRefreshing) setRefreshing(true);
      else setLoading(true);
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        Alert.alert('Error', 'You must be logged in to view your history.');
        return;
      }
      const { data: sessions, error: sessionError } = await supabase
        .from('live_sessions')
        .select('code, start_time, question_set_id')
        .eq('user_id', user.id)
        .order('start_time', { ascending: false })
        .limit(50);

      if (sessionError) throw sessionError;

      if (!sessions || sessions.length === 0) {
        setHistoryData([]);
        return;
      }

      const questionSetIds = [
        ...new Set(sessions.map((s) => s.question_set_id).filter(Boolean)),
      ];

      let questionSetMap: Record<number, { subject: string; topic: string }> = {};
      if (questionSetIds.length > 0) {
        const { data: questionSets, error: qsError } = await supabase
          .from('question_sets')
          .select('id, subject, topic, user_id')
          .in('id', questionSetIds)
          .eq('user_id', user.id);

        if (qsError) throw qsError;

        questionSets?.forEach((qs) => {
          questionSetMap[qs.id] = { subject: qs.subject, topic: qs.topic };
        });
      }

      const mergedData = sessions.map((session) => ({
        code: session.code,
        start_time: session.start_time,
        question_set_id: session.question_set_id,
        subject:
          session.question_set_id && questionSetMap[session.question_set_id]
            ? questionSetMap[session.question_set_id].subject
            : '—',
        topic:
          session.question_set_id && questionSetMap[session.question_set_id]
            ? questionSetMap[session.question_set_id].topic
            : '—',
      }));

      setHistoryData(mergedData);
    } catch (error: any) {
      console.error('Error fetching history:', error.message);
      Alert.alert(
        'Error',
        'Unable to fetch your session history. Please try again later.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const onRefresh = () => fetchHistory(true);

  const formatStartTime = (isoString: string) => {
    if (!isoString) return 'N/A';
    try {
      const date = new Date(isoString);
      return date.toLocaleString('en-US', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return 'Invalid Date';
    }
  };

  if (loading && historyData.length === 0) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <ActivityIndicator size="large" color="#7AC6D2" />
        <Text style={styles.loadingText}>Loading your session history...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={onRefresh} style={styles.refreshButton}>
        <Text style={styles.refreshButtonText}>
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </Text>
      </TouchableOpacity>

      {historyData.length === 0 && !loading ? (
        <View style={[styles.centerContent, { flex: 1 }]}>
          <Text style={styles.noHistoryText}>No sessions found for your account.</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.listContainer}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        >
          {historyData.map((session, index) => (
            <View key={index} style={styles.sessionCard}>
              <Text style={styles.codeText}>Session Code: {session.code}</Text>
              <Text style={styles.metaText}>
                Subject: {session.subject} | Topic: {session.topic}
              </Text>
              <Text style={styles.timestampText}>
                Started: {formatStartTime(session.start_time)}
              </Text>
            </View>
          ))}
          {refreshing && (
            <View style={styles.centerContent}>
              <ActivityIndicator size="small" color="#7AC6D2" />
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}
