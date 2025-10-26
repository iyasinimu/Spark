import { useFonts } from 'expo-font';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect } from 'react';
import { Alert, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { supabase } from '../lib/supabase';

interface Question {
    id: string | number;
    question: string;
    options: string[];
    correct_index: number;
    marks: number;
    neg_marks: number;
    question_set_id: string;
    question_image?: string;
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

export default function ResultScreen() {
    const { questions: questionsJson, userAnswers: userAnswersJson, results: resultsJson, totalQuestions: totalQuestionsString, studentName, pin, studentRoll } =
        useLocalSearchParams<{
            questions: string;
            userAnswers: string;
            results: string;
            totalQuestions: string;
            studentName?: string;
            pin?: string;
            studentRoll?: string;
        }>();

    const questions: Question[] = questionsJson ? JSON.parse(questionsJson) : [];
    const userAnswers: Answers = userAnswersJson ? JSON.parse(userAnswersJson) : {};
    const results: Results | null = resultsJson ? JSON.parse(resultsJson) : null;
    const totalQuestions: number = totalQuestionsString ? parseInt(totalQuestionsString, 10) : 0;

    const totalPossibleMarks = questions.reduce((acc, q) => acc + (q.marks || 1), 0);


    const [fontsLoaded] = useFonts({
        'Fruktur': require('../assets/fonts/Fruktur.ttf'),
    });

    useEffect(() => {
        const uploadExamSession = async () => {
            try {
                if (!results || !totalQuestions) return;

                const { correct, wrong } = results;
                const score = results.finalScore; 

                const { error } = await supabase.from('exam_sessions').insert([
                    {
                        student_id: null,
                        student_name: studentName || 'Unknown Student',
                        score: score,
                        total_questions: totalQuestions,
                        correct_answers: correct,
                        wrong_answers: wrong,
                        completed: true,
                        submitted_at: new Date().toISOString(),
                        pin: pin ? Number(pin) : null,
                        roll_no: studentRoll
                    },
                ]);

                if (error) {
                    console.error('Error uploading exam session:', error.message);
                    Alert.alert('Upload Failed', 'Could not upload your exam result.');
                } else {
                    console.log('Exam session uploaded successfully');
                }
            } catch (err) {
                console.error('Unexpected error:', err);
            }
        };

        uploadExamSession();
    }, [results]);

    const getCorrectAnswer = (question: Question): string | undefined => {
        if (question.correct_index >= 0 && question.correct_index < question.options.length) {
            return question.options[question.correct_index];
        }
        return undefined;
    };

    const isValidUrl = (url: string): boolean => {
        try {
            new URL(url);
            return true;
        } catch {
            return false;
        }
    };

    if (!fontsLoaded) {
        return (
            <View style={styles.loadingContainer}>
                <Text style={styles.loadingText}>Loading Results...</Text>
            </View>
        );
    }

    if (!results || questions.length === 0 || totalQuestions === 0) {
        return (
            <View style={styles.loadingContainer}>
                <Text style={styles.errorText}>Could not load exam results. Missing data.</Text>
            </View>
        );
    }

    const percentageScore = totalPossibleMarks > 0 ? (results.finalScore / totalPossibleMarks) * 100 : 0;
    const scoreText = `${results.finalScore}/${totalPossibleMarks}`;

    return (
        <View style={styles.container}>
            <View style={styles.headerContainer}>
                                <View style={{flex:1}}>
                                    <Text style={styles.header}>Exam Results</Text>
                                    {studentName ? (
                                        <Text style={{textAlign: 'center', color: '#1e293b', fontWeight: '700', marginTop: 6}}>{studentName}</Text>
                                    ) : null}
                                </View>
            </View>

            <ScrollView contentContainerStyle={styles.resultsContainer}>
                <View style={styles.resultsCard}>
                    <Text style={styles.resultsTitle}>Performance Summary</Text>

                    <View style={styles.scoreCircle}>
                        <Text style={styles.scoreText}>
                            {percentageScore.toFixed(1)}%
                        </Text>
                    </View>

                    <View style={styles.statsContainer}>
                        <View style={[styles.statItem, styles.correctStat]}>
                            <Text style={styles.statNumber}>{results.correct}</Text>
                            <Text style={styles.statLabel}>Correct</Text>
                        </View>

                        <View style={[styles.statItem, styles.wrongStat]}>
                            <Text style={styles.statNumber}>{results.wrong}</Text>
                            <Text style={styles.statLabel}>Incorrect</Text>
                        </View>

                        <View style={[styles.statItem, styles.unansweredStat]}>
                            <Text style={styles.statNumber}>{results.unanswered}</Text>
                            <Text style={styles.statLabel}>Unanswered</Text>
                        </View>
                    </View>

                    <View style={styles.scoreContainer}>
                        <Text style={styles.scoreTextFinal}>
                            Total Score: {scoreText}
                        </Text>
                    </View>
                </View>
                
                {/* Question Review Section */}
                <View style={styles.reviewContainer}>
                    <Text style={styles.reviewTitle}>Detailed Review</Text>
                    {questions.map((question, index) => {
                        const userAnswer = userAnswers[question.id];
                        const correctAnswer = getCorrectAnswer(question);
                        const isCorrect = userAnswer === correctAnswer;
                        const isUnanswered = !userAnswer;

                        return (
                            <View key={question.id} style={[
                                styles.reviewQuestionCard,
                                isCorrect && styles.correctQuestion,
                                !isCorrect && !isUnanswered && styles.wrongQuestion,
                                isUnanswered && styles.unansweredQuestion
                            ]}>
                                <View style={styles.reviewQuestionHeader}>
                                    <Text style={styles.reviewQuestionNumber}>Question {index + 1}</Text>
                                    <View style={[
                                        styles.statusBadge,
                                        isCorrect && styles.correctBadge,
                                        !isCorrect && !isUnanswered && styles.wrongBadge,
                                        isUnanswered && styles.unansweredBadge
                                    ]}>
                                        <Text style={styles.statusText}>
                                            {isCorrect ? 'CORRECT' : !isUnanswered ? 'INCORRECT' : 'UNANSWERED'}
                                        </Text>
                                    </View>
                                </View>

                                {/* Question Image Display */}
                                {question.question_image && isValidUrl(question.question_image) && (
                                    <View style={styles.imageContainer}>
                                        <Image 
                                            source={{ uri: question.question_image }}
                                            style={styles.questionImage}
                                            resizeMode="contain"
                                        />
                                    </View>
                                )}

                                <Text style={styles.reviewQuestionText}>{question.question}</Text>

                                {/* Options List for Review */}
                                <View style={styles.reviewOptionsContainer}>
                                    {question.options.map((option, optionIndex) => {
                                        const isUserAnswer = option === userAnswer;
                                        const isCorrectAnswer = option === correctAnswer;

                                        let optionStyle = styles.reviewOptionButton;
                                        let optionTextStyle = styles.reviewOptionText;
                                        let optionCircleStyle = styles.reviewOptionCircle;
                                        let optionLetterStyle = styles.reviewOptionLetter;
                                        let indicatorMessage = '';

                                        // 1. Correct Answer: Green (Highest priority)
                                        if (isCorrectAnswer) {
                                            optionStyle = { ...optionStyle, ...styles.reviewOptionCorrect };
                                            optionTextStyle = { ...optionTextStyle, ...styles.reviewOptionTextCorrect };
                                            optionCircleStyle = { ...optionCircleStyle, ...styles.reviewOptionCircleCorrect };
                                            optionLetterStyle = { ...optionLetterStyle, ...styles.reviewOptionLetterSelected };
                                            indicatorMessage = isUserAnswer ? 'Your Correct Answer' : 'Correct Answer';
                                        }
                                        // 2. User's Wrong Answer: Red
                                        else if (isUserAnswer && !isCorrectAnswer) {
                                            optionStyle = { ...optionStyle, ...styles.reviewOptionWrong };
                                            optionTextStyle = { ...optionTextStyle, ...styles.reviewOptionTextWrong };
                                            optionCircleStyle = { ...optionCircleStyle, ...styles.reviewOptionCircleWrong };
                                            optionLetterStyle = { ...optionLetterStyle, ...styles.reviewOptionLetterSelected };
                                            indicatorMessage = 'Your Incorrect Answer';
                                        }

                                        return (
                                            <View
                                                key={optionIndex}
                                                style={optionStyle}
                                            >
                                                <View style={styles.optionContent}>
                                                    <View style={optionCircleStyle}>
                                                        <Text style={optionLetterStyle}>
                                                            {String.fromCharCode(65 + optionIndex)}
                                                        </Text>
                                                    </View>
                                                    <Text style={optionTextStyle}>
                                                        {option}
                                                    </Text>
                                                </View>
                                                {indicatorMessage !== '' && (
                                                    <Text style={
                                                        indicatorMessage.includes('Incorrect') ? styles.indicatorTextWrong : styles.indicatorText
                                                    }>
                                                        {indicatorMessage}
                                                    </Text>
                                                )}
                                            </View>
                                        );
                                    })}
                                </View>
                                {/* End Options List for Review */}

                            </View>
                        );
                    })}
                </View>
                <View style={styles.bottomSpacing} />
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#56e0e0',
        paddingTop: 50,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#f8fafc',
    },
    loadingText: {
        marginTop: 10,
        fontSize: 18,
        color: '#64748b',
        fontWeight: '600',
    },
    errorText: {
        fontSize: 18,
        color: '#dc2626',
        textAlign: 'center',
        fontWeight: '600',
    },
    headerContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        marginBottom: 20,
    },
    header: {
        fontSize: 28,
        fontFamily: 'Fruktur',
        textAlign: 'center',
        color: '#1e293b',
        flex: 1,
        fontWeight: 'bold',
    },
    // Results Screen Styles
    resultsContainer: {
        paddingHorizontal: 20,
        paddingBottom: 30,
    },
    resultsCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 24,
        marginVertical: 8,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 6,
        elevation: 3,
    },
    resultsTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#1e293b',
        marginBottom: 20,
        textAlign: 'center',
    },
    scoreCircle: {
        width: 140,
        height: 140,
        borderRadius: 70,
        backgroundColor: '#3b82f6',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 24,
        borderWidth: 4,
        borderColor: '#0040f2ff',
        shadowColor: '#4575c2ff',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    scoreText: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#ffffff',
    },
    scoreLabel: {
        fontSize: 14,
        color: '#ffffff',
        fontWeight: '600',
        marginTop: 4,
        textAlign: 'center',
    },
    statsContainer: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        width: '100%',
        marginBottom: 20,
    },
    statItem: {
        alignItems: 'center',
        padding: 9,
        borderRadius: 12,
        minWidth: 80,
        borderWidth: 2,
    },
    correctStat: {
        backgroundColor: '#f0fdf4',
        borderColor: '#16a34a',
    },
    wrongStat: {
        backgroundColor: '#fef2f2',
        borderColor: '#dc2626',
    },
    unansweredStat: {
        backgroundColor: '#f8fafc',
        borderColor: '#64748b',
    },
    statNumber: {
        fontSize: 18,
        fontWeight: 'bold',
        marginBottom: 4,
        color: '#1e293b',
    },
    statLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#475569',
        textAlign: 'center',
    },
    scoreContainer: {
        backgroundColor: '#1e293b',
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderRadius: 8,
    },
    scoreTextFinal: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#ffffff',
    },
    reviewContainer: {
        marginTop: 24,
    },
    reviewTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: '#1e293b',
        marginBottom: 16,
        textAlign: 'center',
    },
    reviewQuestionCard: {
        backgroundColor: '#ffffff',
        borderRadius: 12,
        padding: 16,
        marginVertical: 8,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 2,
    },
    correctQuestion: {
        borderColor: '#16a34a',
        backgroundColor: '#f0fdf4',
    },
    wrongQuestion: {
        borderColor: '#dc2626',
        backgroundColor: '#fef2f2',
    },
    unansweredQuestion: {
        borderColor: '#64748b',
        backgroundColor: '#f8fafc',
    },
    reviewQuestionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    reviewQuestionNumber: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#1e293b',
    },
    statusBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 12,
    },
    correctBadge: {
        backgroundColor: '#16a34a',
    },
    wrongBadge: {
        backgroundColor: '#dc2626',
    },
    unansweredBadge: {
        backgroundColor: '#64748b',
    },
    statusText: {
        fontSize: 11,
        fontWeight: 'bold',
        color: '#ffffff',
        letterSpacing: 0.5,
    },
    reviewQuestionText: {
        fontSize: 15,
        color: '#334155',
        fontWeight: '500',
        marginBottom: 16,
        lineHeight: 22,
    },
    reviewOptionsContainer: {
        gap: 8,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#e2e8f0',
    },
    reviewOptionButton: {
        padding: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#d1d5db',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#ffffff',
    },
    reviewOptionCorrect: {
        backgroundColor: '#f0fdf4',
        borderColor: '#16a34a',
        borderWidth: 1,
    },
    reviewOptionWrong: {
        backgroundColor: '#fef2f2',
        borderColor: '#dc2626',
        borderWidth: 1,
    },
    reviewOptionText: {
        fontSize: 14,
        color: '#475569',
        flex: 1,
        paddingRight: 10,
        lineHeight: 20,
    },
    reviewOptionTextCorrect: {
        fontWeight: '600',
        color: '#166534',
    },
    reviewOptionTextWrong: {
        fontWeight: '600',
        color: '#991b1b',
    },
    reviewOptionCircle: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#f1f5f9',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
        borderWidth: 1,
        borderColor: '#cbd5e1',
    },
    reviewOptionCircleCorrect: {
        backgroundColor: '#16a34a',
        borderColor: '#15803d',
    },
    reviewOptionCircleWrong: {
        backgroundColor: '#dc2626',
        borderColor: '#b91c1c',
    },
    reviewOptionLetter: {
        fontSize: 12,
        fontWeight: 'bold',
        color: '#475569',
    },
    indicatorText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#16a34a',
        fontStyle: 'italic',
    },
    indicatorTextWrong: {
        fontSize: 12,
        fontWeight: '600',
        color: '#dc2626',
        fontStyle: 'italic',
    },
    reviewOptionLetterSelected: {
        color: '#ffffff',
    },
    optionContent: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    // Image styles
    imageContainer: {
        marginBottom: 12,
        alignItems: 'center',
    },
    questionImage: {
        width: '100%',
        height: 200,
        borderRadius: 8,
        backgroundColor: '#f8fafc',
    },
    bottomSpacing: {
        height: 20,
    }
});