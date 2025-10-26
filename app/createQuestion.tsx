import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    Alert,
    Image,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { RadioButton } from 'react-native-paper';
import { supabase } from '../lib/supabase';

type Question = {
    id: string;
    question: string;
    options: string[];
    correct_index: number | null;
    marks: number | null;
    neg_marks: number | null;
    image_url: string | null;
    image_uri_temp?: string | null;
    marks_str?: string;
    neg_marks_str?: string;
};

export default function EditQuestion() {
    const { question_set_id, subject, topic } = useLocalSearchParams();
    const [questions, setQuestions] = useState<Question[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchQuestions = async () => {
        setLoading(true);
        const { data, error } = await supabase
            .from('questions')
            .select('*')
            .eq('question_set_id', question_set_id)
            .order('created_at', { ascending: true });

        if (error) {
            Alert.alert('Error fetching questions');
            console.log('Fetch error:', error);
        } else if (data) {
            const questionsWithTemp = data.map(q => ({
                ...q,
                image_uri_temp: null,
                marks_str: q.marks != null ? String(q.marks) : '',
                neg_marks_str: q.neg_marks != null ? String(q.neg_marks) : '',
            }));
            setQuestions(questionsWithTemp);
        }
        setLoading(false);
    };

    useEffect(() => {
        fetchQuestions();
    }, []);

    const pickImage = async (index: number) => {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
            Alert.alert('Permission required', 'Media library permission is required to pick images.');
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            allowsEditing: true,
            quality: 1,
        });

        if (!result.canceled && result.assets && result.assets.length > 0) {
            const newQuestions = [...questions];
            newQuestions[index].image_uri_temp = result.assets[0].uri;
            setQuestions(newQuestions);
        }
    };

    const addNewQuestionForm = () => {
        const newQuestion: Question = {
            id: `temp-${Date.now()}`,
            question: '',
            options: ['', '', '', ''],
            correct_index: 0,
            marks: 1,
            neg_marks: 0,
            image_url: null,
            image_uri_temp: null,
            marks_str: '1',
            neg_marks_str: '0',
        };
        setQuestions([...questions, newQuestion]);
    };

    const uploadImage = async (uri: string) => {
        const fileName = uri.split('/').pop()!;

        const originalName = uri.split('/').pop() || `image_${Date.now()}.jpg`;
        const filePath = `questions/${Date.now()}_${originalName}`;

        const response = await fetch(uri);
        if (!response.ok) throw new Error('Failed to fetch file for upload');
        const arrayBuffer = await response.arrayBuffer();
        const uint8Array = new Uint8Array(arrayBuffer);

        const { error: uploadError } = await supabase.storage
            .from('questions')
            .upload(filePath, uint8Array, {
                contentType: response.headers.get('Content-Type') || 'image/jpeg',
                upsert: true,
            });

        if (uploadError) throw uploadError;

        const publicUrlResponse = supabase.storage
            .from('questions')
            .getPublicUrl(filePath);

        if (!publicUrlResponse || !publicUrlResponse.data || !publicUrlResponse.data.publicUrl) {
            throw new Error('Failed to get public URL');
        }

        return publicUrlResponse.data.publicUrl;
    };


    const saveQuestion = async (index: number) => {
        const q = questions[index];

        if (!q.question || q.options.includes('') || q.correct_index === null) {
            Alert.alert('Error', 'Please fill all fields and select the correct option.');
            return;
        }

        try {
            let imageUrl = q.image_url;

            if (q.image_uri_temp) {
                imageUrl = await uploadImage(q.image_uri_temp);
            }

            const parseNum = (s?: string | null, fallback?: number | null) => {
                if (!s) return fallback ?? null;
                const trimmed = s.trim();
                if (trimmed === '') return null;
                const normalized = trimmed.replace(',', '.');
                const parsed = parseFloat(normalized);
                return isNaN(parsed) ? null : parsed;
            };

            const marksVal = parseNum(q.marks_str, q.marks);
            const negMarksVal = parseNum(q.neg_marks_str, q.neg_marks);

            if (q.id.startsWith('temp-')) {
                const { data, error } = await supabase
                    .from('questions')
                    .insert({
                        question_set_id,
                        question: q.question,
                        options: q.options,
                        correct_index: q.correct_index,
                        marks: marksVal,
                        neg_marks: negMarksVal,
                        image_url: imageUrl,
                    })
                    .select()
                    .single();

                if (error) throw error;

                const updated = [...questions];
                updated[index] = {
                    ...data,
                    image_uri_temp: null,
                    marks_str: data.marks != null ? String(data.marks) : '',
                    neg_marks_str: data.neg_marks != null ? String(data.neg_marks) : '',
                };
                setQuestions(updated);
                Alert.alert('Success', 'Question added successfully!');
            } else {
                const { error } = await supabase
                    .from('questions')
                    .update({
                        question: q.question,
                        options: q.options,
                        correct_index: q.correct_index,
                        marks: marksVal,
                        neg_marks: negMarksVal,
                        image_url: imageUrl,
                    })
                    .eq('id', q.id);

                if (error) throw error;

                const updated = [...questions];
                updated[index].image_url = imageUrl;
                updated[index].image_uri_temp = null;
                updated[index].marks = marksVal;
                updated[index].neg_marks = negMarksVal;
                updated[index].marks_str = marksVal != null ? String(marksVal) : '';
                updated[index].neg_marks_str = negMarksVal != null ? String(negMarksVal) : '';
                setQuestions(updated);
                Alert.alert('Success', 'Question updated successfully!');
            }
        } catch (err: any) {
            console.log('Save error:', err.message);
            Alert.alert('Failed to save question');
        }
    };

    const deleteQuestion = async (index: number) => {
        const q = questions[index];

        try {
            if (q.id.startsWith('temp-')) {
                const updated = [...questions];
                updated.splice(index, 1);
                setQuestions(updated);
                return;
            }

            const { error } = await supabase.from('questions').delete().eq('id', q.id);
            if (error) throw error;

            const updated = [...questions];
            updated.splice(index, 1);
            setQuestions(updated);
            Alert.alert('Success', 'Question deleted successfully!');
        } catch (err: any) {
            Alert.alert('Delete failed');
            console.log('Delete error:', err.message);
        }
    };

    if (loading) return <Text style={{ padding: 20 }}>Loading...</Text>;

    return (
        <ScrollView contentContainerStyle={styles.scrollContent}>
            <Text style={styles.heading}>Create Questions</Text>
            <Text style={styles.subheading}>
                {subject} - {topic}
            </Text>

            {questions.map((q, idx) => (
                <View key={q.id} style={styles.card}>
                    <Text style={styles.blockTitle}>Question {idx + 1}</Text>

                    <TextInput
                        style={styles.input}
                        placeholder="Question"
                        placeholderTextColor="gray"
                        value={q.question}
                        onChangeText={(text) => {
                            const updated = [...questions];
                            updated[idx].question = text;
                            setQuestions(updated);
                        }}
                    />

                    <TouchableOpacity style={styles.uploadButton} onPress={() => pickImage(idx)}>
                        <Text style={styles.uploadText}>+ Upload/Change Image</Text>
                    </TouchableOpacity>

                    {(q.image_uri_temp || q.image_url) && (
                        <Image source={{ uri: q.image_uri_temp || q.image_url! }} style={styles.preview} />
                    )}

                    <Text style={styles.label}>Options:</Text>
                    <RadioButton.Group
                        onValueChange={(value) => {
                            const updated = [...questions];
                            updated[idx].correct_index = parseInt(value);
                            setQuestions(updated);
                        }}
                        value={q.correct_index !== null ? q.correct_index.toString() : '0'}
                    >
                        {q.options.map((opt, i) => (
                            <View key={i} style={styles.optionRow}>
                                <RadioButton value={i.toString()} />
                                <TextInput
                                    style={styles.optionInput}
                                    value={opt}
                                    placeholder={`Option ${i + 1}`}
                                    placeholderTextColor="gray"
                                    onChangeText={(text) => {
                                        const updated = [...questions];
                                        updated[idx].options[i] = text;
                                        setQuestions(updated);
                                    }}
                                />
                            </View>
                        ))}
                    </RadioButton.Group>

                    <View style={styles.markRow}>
                        <View style={styles.markContainer}>
                            <Text>Marks</Text>
                            <TextInput
                                style={styles.marksInput}
                                value={q.marks_str ?? (q.marks !== null ? q.marks.toString() : '')}
                                onChangeText={(text) => {
                                    const updated = [...questions];
                                    updated[idx].marks_str = text;
                                    setQuestions(updated);
                                }}
                                keyboardType="decimal-pad"
                            />
                        </View>
                        <View style={styles.markContainer}>
                            <Text>Neg. Mark</Text>
                            <TextInput
                                style={styles.marksInput}
                                value={q.neg_marks_str ?? (q.neg_marks !== null ? q.neg_marks.toString() : '')}
                                onChangeText={(text) => {
                                    const updated = [...questions];
                                    updated[idx].neg_marks_str = text;
                                    setQuestions(updated);
                                }}
                                keyboardType="decimal-pad"
                            />
                        </View>
                    </View>

                    <View style={styles.buttonRow}>
                        <TouchableOpacity style={styles.deleteBtn} onPress={() => deleteQuestion(idx)}>
                            <Text style={styles.buttonText}>Delete</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.saveBtn} onPress={() => saveQuestion(idx)}>
                            <Text style={styles.buttonText}>{q.id.startsWith('temp-') ? 'Save' : 'Update'}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            ))}

            <TouchableOpacity style={styles.addNewBtn} onPress={addNewQuestionForm}>
                <Text style={{ fontWeight: 'bold' }}>+ Add New Question</Text>
            </TouchableOpacity>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    scrollContent: {
        paddingBottom: 50,
        paddingHorizontal: 20,
        paddingTop: 60,
        backgroundColor: '#A8FBD3',
    },
    heading: {
        fontSize: 22,
        fontWeight: 'bold',
        textAlign: 'center',
        color: 'black',
    },
    subheading: {
        fontSize: 16,
        textAlign: 'center',
        marginBottom: 20,
        color: 'black',
    },
    card: {
        marginBottom: 40,
        borderBottomWidth: 1,
        paddingBottom: 20,
    },
    blockTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        marginBottom: 10,
        color: 'black',
    },
    input: {
        backgroundColor: '#DDF4E7',
        borderRadius: 10,
        paddingHorizontal: 10,
        height: 45,
        marginBottom: 15,
    },
    uploadButton: {
        backgroundColor: 'white',
        padding: 15,
        borderRadius: 10,
        alignItems: 'center',
        marginBottom: 10,
    },
    uploadText: {
        color: '#333',
        fontWeight: 'bold',
    },
    preview: {
        height: 150,
        resizeMode: 'contain',
        marginBottom: 10,
    },
    label: {
        fontWeight: 'bold',
        marginBottom: 5,
        color: 'white',
    },
    optionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 10,
    },
    optionInput: {
        backgroundColor: 'white',
        borderRadius: 10,
        flex: 1,
        height: 40,
        paddingHorizontal: 10,
    },
    markRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginVertical: 10,
    },
    markContainer: {
        flex: 1,
        marginHorizontal: 5,
        color: 'white',
    },
    marksInput: {
        backgroundColor: 'white',
        borderRadius: 10,
        paddingHorizontal: 10,
        height: 40,
        marginTop: 5,
    },
    buttonRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 10,
    },
    deleteBtn: {
        backgroundColor: '#000000',
        padding: 12,
        borderRadius: 10,
        flex: 0.45,
        alignItems: 'center',
    },
    saveBtn: {
        backgroundColor: '#00b300',
        padding: 12,
        borderRadius: 10,
        flex: 0.45,
        alignItems: 'center',
    },
    buttonText: {
        color: 'white',
        fontWeight: 'bold',
    },
    addNewBtn: {
        backgroundColor: 'white',
        padding: 12,
        borderRadius: 10,
        alignItems: 'center',
    },
});