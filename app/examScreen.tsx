import Constants from 'expo-constants';
import { useFonts } from 'expo-font';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '../lib/supabase';

interface Question {
  id: string;
  question: string;
  options: string[];
  correct_index: number;
  marks: number;
  neg_marks: number;
  image_url: string | null;
  question_set_id: string;
}

interface Answers {
 [questionId: string]: string;
}

interface Results {
  correct: number;
  wrong: number;
  unanswered: number;
  totalPositiveMarks: number;
  totalNegativeMarks: number;
  finalScore: number;
}

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
const statusBarHeight = Constants.statusBarHeight;

export default function ExamScreen() {
  const { pin, studentName, studentRoll } = useLocalSearchParams<{ pin: string; studentName?: string; studentRoll?: string }>();

  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [userAnswers, setUserAnswers] = useState<Answers>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [subjectName, setSubjectName] = useState<string | null>(null);
  const [topicName, setTopicName] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [timerReady, setTimerReady] = useState(false);
  const [questionSetId, setQuestionSetId] = useState<string | null>(null);

  const [fontsLoaded, fontError] = useFonts({
    Fruktur: require('../assets/fonts/Fruktur.ttf'),
  });

  useEffect(() => {
    if (!pin) {
      Alert.alert('Error', 'Missing pin.');
      return;
    }

    const fetchSession = async () => {
      try {
        const { data, error } = await supabase
          .from('live_sessions')
          .select('id, question_set_id, duration_minutes, start_time')
          .eq('code', Number(pin))
          .single();

        if (error) throw error;
        if (!data) {
          Alert.alert('Error', 'Session not found.');
          return;
        }

       if (studentRoll) {
         const { error: rollErr, count } = await supabase
           .from('exam_sessions')           
           .select('id', { count: 'exact', head: true })
           .eq('pin', Number(pin))
           .eq('roll_no', studentRoll);

         if (rollErr) {
           console.error('Failed to check roll_no usage:', rollErr.message ?? rollErr);
         } else if ((count ?? 0) > 1) {
           Alert.alert('Duplicate Roll Number', 'This roll number has already been used for this exam. You will be returned to the student screen.', [
             {
               text: 'OK',
               onPress: () => router.replace({ pathname: '/student' }),
             },
           ]);
           return;
         }
       }

         setQuestionSetId(data.question_set_id);
 
         const durationSeconds = (data.duration_minutes ?? 30) * 60;
         if (data.start_time) {
           const startTime = new Date(data.start_time).getTime();
           const currentTime = new Date().getTime();
           const elapsed = Math.max(0, Math.floor((currentTime - startTime) / 1000));
           setTimeLeft(Math.max(0, durationSeconds - elapsed));
         } else {
           setTimeLeft(durationSeconds);
         }
 
         setTimerReady(true);
       } catch (error: any) {
         console.error('Failed to fetch session details:', error.message);
         Alert.alert('Error', `Could not fetch session: ${error.message}`);
       }
     };
 
     fetchSession();
   }, [pin]);

  useEffect(() => {
    if (!timerReady || timeLeft === null || timeLeft <= 0) return;
    const timer = setTimeout(() => setTimeLeft((prev) => (prev ? prev - 1 : prev)), 1000);
    return () => clearTimeout(timer);
  }, [timeLeft, timerReady]);

  useEffect(() => {
    if (timerReady && timeLeft === 0 && !isSubmitting && questions.length > 0) {
      Alert.alert('Time Up!', 'Submitting your exam now.');
      submitAnswers();
    }
  }, [timeLeft, timerReady, isSubmitting, questions.length]);

  // Fetch Questions
  useEffect(() => {
    if (!questionSetId) return;

    const fetchQuestions = async () => {
      try {
        const { data, error } = await supabase
          .from('questions')
          .select('*')
          .eq('question_set_id', questionSetId)
          .order('created_at', { ascending: true });

        if (error) throw error;
        if (data) {
          const validatedQuestions = data.map((q: any) => ({
            ...q,
            options: Array.isArray(q.options) ? q.options : [],
            correct_index: typeof q.correct_index === 'number' ? q.correct_index : 0,
            marks: typeof q.marks === 'number' ? q.marks : 1,
            neg_marks: typeof q.neg_marks === 'number' ? q.neg_marks : 0,
          })) as Question[];
          setQuestions(validatedQuestions);
        }
      } catch (err: any) {
        console.error('Failed to fetch questions:', err.message);
        Alert.alert('Error', 'Could not load questions.');
      }
    };

    fetchQuestions();
  }, [questionSetId]);

  useEffect(() => {
    if (!questionSetId) return;
    const fetchMeta = async () => {
      try {
        const { data } = await supabase
          .from('question_sets')
          .select('subject, topic')
          .eq('id', questionSetId)
          .single();
        if (data) {
          setSubjectName(data.subject);
          setTopicName(data.topic);
        }
      } catch (err) {
        console.warn('Could not fetch question set meta:', err);
      }
    };
    fetchMeta();
  }, [questionSetId]);

  useEffect(() => {
    if (timerReady && questions.length >= 0) setLoading(false);
  }, [questions, timerReady]);

  const handleAnswerSelect = (questionId: string, selectedOption: string) => {
    setUserAnswers((prev) => {
      const newAnswers = { ...prev };
      if (prev[questionId] === selectedOption) delete newAnswers[questionId];
      else newAnswers[questionId] = selectedOption;
      return newAnswers;
    });
  };

  const getCorrectAnswer = (q: Question) => q.options[q.correct_index] ?? '';

  const calculateResults = (): Results => {
    let correct = 0, wrong = 0, unanswered = 0;
    let totalPositiveMarks = 0;
    let totalNegativeMarks = 0; 

    questions.forEach((q) => {
      const ans = userAnswers[q.id];
      const correctAns = getCorrectAnswer(q);

      if (!ans) {
        unanswered++;
      } else if (ans === correctAns) {
        correct++;
        totalPositiveMarks += q.marks;
      } else {
        wrong++;
        totalNegativeMarks += q.neg_marks;
      }
    });

    return {
      correct,
      wrong,
      unanswered,
      totalPositiveMarks,
      totalNegativeMarks,
      finalScore: totalPositiveMarks - totalNegativeMarks,
    };
  };

  const submitAnswers = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const results = calculateResults();
      router.replace({
        pathname: '/resultScreen',
        params: {
          questions: JSON.stringify(questions),
          userAnswers: JSON.stringify(userAnswers),
          results: JSON.stringify(results),
          totalQuestions: questions.length.toString(),
          studentName: studentName ?? '',
          pin: pin,
          studentRoll: studentRoll ?? '',
        },
      });
    } catch (err: any) {
      console.error(err);
      Alert.alert('Error', 'Failed to submit exam.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = () => {
    const answeredCount = Object.keys(userAnswers).length;
    if (answeredCount < questions.length) {
      Alert.alert('Incomplete Exam', `You answered ${answeredCount}/${questions.length}. Submit anyway?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Submit', onPress: submitAnswers },
      ]);
    } else submitAnswers();
  };

  const formatTime = (s: number | null) => {
    if (s === null) return '--:--';
    const m = Math.floor(s / 60), sec = s % 60;
    return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  if (loading || (!fontsLoaded && !fontError)) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#FF6B6B" />
        <Text style={styles.loadingText}>Loading Exam...</Text>
      </View>
    );
  }

  if (questions.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.errorText}>Please Wait...</Text>
      </View>
    );
  }

  const answeredCount = Object.keys(userAnswers).length;
  const progressPercentage = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;

  return (
    <View style={styles.container}>
      <View style={styles.headerContainer}>
        <View style={styles.headerContent}>
          <View style={styles.headerTextContainer}>
            <Text style={styles.header}>{subjectName} {topicName ? `— ${topicName}` : ''}</Text>
            <Text style={styles.progressText}>{answeredCount}/{questions.length} Answered</Text>
          </View>
          <View style={styles.timerContainer}>
            <Text style={styles.timerText}>{formatTime(timeLeft)}</Text>
          </View>
        </View>
        <View style={styles.progressBarContainer}>
          <View style={[styles.progressBar, { width: `${progressPercentage}%` }]} />
        </View>
      </View>

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        {questions.map((q, i) => {
          const isAnswered = userAnswers[q.id];
          return (
            <View key={q.id} style={[styles.questionCard, isAnswered && styles.answeredCard]}>
              <View style={styles.questionHeader}>
                <View style={styles.questionMeta}>
              
                  <Text style={styles.questionNumber}>Question {i + 1}</Text>
                  <Text style={styles.marksText}>
                    Marks: <Text style={styles.positiveMarks}>+{q.marks}</Text> / <Text style={styles.negativeMarks}>-{q.neg_marks}</Text>
                  </Text>
                </View>
                {isAnswered && <View style={styles.answeredIndicator}><Text style={styles.answeredText}>Answered</Text></View>}
              </View>
              <Text style={styles.questionText}>{q.question}</Text>
              {q.image_url && <Image source={{ uri: q.image_url }} style={styles.questionImage} resizeMode="contain" />}
              <View style={styles.optionsContainer}>
                {q.options.map((opt, idx) => {
                  const selected = userAnswers[q.id] === opt;
                  return (
                    <TouchableOpacity
                      key={idx}
                      style={[styles.optionButton, selected && styles.optionSelected]}
                      onPress={() => handleAnswerSelect(q.id, opt)}
                      disabled={isSubmitting || timeLeft === 0}
                    >
                      <View style={styles.optionContent}>
                        <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{opt}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          );
        })}

        <TouchableOpacity style={[styles.submitButton, (isSubmitting || timeLeft === 0) && styles.submitButtonDisabled]} onPress={handleSubmit} disabled={isSubmitting || timeLeft === 0}>
          {isSubmitting ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={styles.submitButtonText}>{timeLeft === 0 ? 'Time Up!' : 'Submit Exam'}</Text>}
        </TouchableOpacity>
        <View style={styles.bottomSpacing} />
      </ScrollView>
    </View>
  );
}

// Styles (unchanged)
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#56e0e0' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: '#56e0e0' },
  loadingText: { marginTop: 10, fontSize: 18, color: '#FF6B6B', fontWeight: '600' },
  errorText: { fontSize: 18, color: '#ef4444', fontWeight: '600', textAlign: 'center' },
  headerContainer: { backgroundColor: '#56e0e0', paddingTop: Platform.OS === 'android' ? statusBarHeight + 10 : statusBarHeight, paddingBottom: 10, paddingHorizontal: 20, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  headerContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  headerTextContainer: { flex: 1, marginRight: 10 },
  header: { fontSize: 28, fontFamily: 'Fruktur', color: '#1e40af', fontWeight: '900', marginBottom: 4 },
  progressText: { fontSize: 14, color: '#334155', fontWeight: '700', backgroundColor: 'rgba(255,255,255,0.7)', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, alignSelf: 'flex-start', marginTop: 4 },
  timerContainer: { backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 25, minWidth: 80, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#1e40af' },
  timerText: { fontSize: 17, fontWeight: '900', color: '#000' },
  progressBarContainer: { height: 7, backgroundColor: 'rgba(255,255,255,0.6)', borderRadius: 4, overflow: 'hidden', marginTop: 5 },
  progressBar: { height: '100%', backgroundColor: '#3b82f6', borderRadius: 4 },
  scrollView: { flex: 1, marginTop: 0 },
  scrollContent: { paddingHorizontal: 15, paddingTop: 10, paddingBottom: 40 },
  questionCard: { backgroundColor: '#fff', borderRadius: 18, padding: 22, marginVertical: 10, borderWidth: 3, borderColor: '#e0f2fe', minHeight: 180 },
  answeredCard: { borderColor: '#3b82f6', backgroundColor: '#f8faff' },
  questionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  questionMeta: { 
    flexDirection: 'column', 
    justifyContent: 'flex-start', 
    alignItems: 'flex-start' 
  },
  questionNumber: { 
    fontSize: 18, 
    fontWeight: '800', 
    color: '#1e40af',
    marginBottom: 4 
  },
  marksText: { 
    fontSize: 10, 
    color: '#64748b', 
    fontWeight: '500',
    flexDirection: 'row', 
    alignItems: 'flex-start',
    right: 62
  },
  positiveMarks: { 
    color: '#22c55e', 
    fontWeight: '500',
    marginRight: 4
  },
  negativeMarks: { 
    color: '#ef4444', 
    fontWeight: '500' 
  },
  answeredIndicator: { backgroundColor: '#22c55e', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  answeredText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  questionText: { fontSize: 18, marginBottom: 20, color: '#1f2937', fontWeight: '600', lineHeight: 26 },
  questionImage: { width: '100%', height: 220, marginBottom: 20 },
  optionsContainer: { gap: 12 },
  optionButton: { backgroundColor: '#f8fafc', padding: 12, borderRadius: 16, borderWidth: 2, borderColor: '#e2e8f0' },
  optionSelected: { backgroundColor: '#3b82f6', borderColor: '#2563eb' },
  optionContent: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  optionCircle: { width: 30, height: 30, borderRadius: 20, backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#cbd5e1' },
  optionCircleSelected: { backgroundColor: '#1e40af', borderColor: '#1e40af' },
  optionLetter: { fontSize: 13, fontWeight: 'bold', color: '#64748b' },
  optionLetterSelected: { color: '#fff' },
  optionText: { fontSize: 14, color: '#374151', flex: 1 },
  optionTextSelected: { color: '#fff', fontWeight: '600' },
  submitButton: { backgroundColor: '#ef4444', padding: 12, borderRadius: 20, marginTop: 10, marginBottom: 10, alignItems: 'center', justifyContent: 'center', minHeight: 70 },
  submitButtonDisabled: { opacity: 0.7, backgroundColor: '#94a3b8' },
  submitButtonText: { color: '#fff', fontSize: 25, fontWeight: 'bold' },
  bottomSpacing: { height: 20 },
});