import { Feather } from '@expo/vector-icons';
import DateTimePicker from "@react-native-community/datetimepicker";
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';

interface FormState {
  firstName: string;
  lastName: string;
  email: string;
  dob: Date;
  password: string;
  confirmPassword: string;
}

interface FormErrors {
  firstName?: string;
  lastName?: string;
  email?: string;
  dob?: string;
  password?: string;
  confirmPassword?: string;
}

const initialFormState: FormState = {
  firstName: '',
  lastName: '',
  email: '',
  dob: new Date(new Date().setFullYear(new Date().getFullYear() - 18)),
  password: '',
  confirmPassword: '',
};

const initialErrors: FormErrors = {};

export default function SignUpLoginScreen() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'signup' | 'login'>('login');
  const [form, setForm] = useState<FormState>(initialFormState);
  const [errors, setErrors] = useState<FormErrors>(initialErrors);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [securePassword, setSecurePassword] = useState(true);
  const [secureConfirmPassword, setSecureConfirmPassword] = useState(true);
  const [loading, setLoading] = useState(false);

  const validateEmail = (email: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const validatePassword = (password: string): { isValid: boolean; message: string } => {
    if (password.length < 6) {
      return { isValid: false, message: 'Password must be at least 6 characters' };
    }
    return { isValid: true, message: '' };
  };

  const validateDOB = (dob: Date): boolean => {
    const today = new Date();
    const minDate = new Date();
    minDate.setFullYear(today.getFullYear() - 100); 
    const maxDate = new Date();
    maxDate.setFullYear(today.getFullYear() - 13);
    
    return dob >= minDate && dob <= maxDate;
  };

  const validateField = (key: keyof FormState, value: any): string => {
    switch (key) {
      case 'firstName':
      case 'lastName':
        if (activeTab === 'signup' && !value.trim()) return `${key === 'firstName' ? 'First name' : 'Last name'} is required`;
        return '';
      
      case 'email':
        if (!value.trim()) return 'Email is required';
        if (!validateEmail(value)) return 'Please enter a valid email address';
        return '';
      
      case 'dob':
        if (activeTab === 'signup' && !validateDOB(value)) return 'You must be between 13 and 100 years old';
        return '';
      
      case 'password':
        const passwordValidation = validatePassword(value);
        return passwordValidation.isValid ? '' : passwordValidation.message;
      
      case 'confirmPassword':
        if (activeTab === 'signup' && value !== form.password) return 'Passwords do not match';
        return '';
      
      default:
        return '';
    }
  };

  const handleChange = (key: keyof FormState, value: string | Date) => {
    setForm(prev => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors(prev => ({ ...prev, [key]: '' }));
    }
  };

  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};
    
    newErrors.email = validateField('email', form.email);
    newErrors.password = validateField('password', form.password);

    if (activeTab === 'signup') {
      newErrors.firstName = validateField('firstName', form.firstName);
      newErrors.lastName = validateField('lastName', form.lastName);
      newErrors.dob = validateField('dob', form.dob);
      newErrors.confirmPassword = validateField('confirmPassword', form.confirmPassword);
    }

    const finalErrors = Object.keys(newErrors).reduce((acc, key) => {
        if (newErrors[key as keyof FormErrors]) {
            acc[key as keyof FormErrors] = newErrors[key as keyof FormErrors];
        }
        return acc;
    }, {} as FormErrors);

    setErrors(finalErrors);
    return Object.keys(finalErrors).length === 0;
  };

  const resetForm = () => {
    setForm(initialFormState);
    setErrors(initialErrors);
    setSecurePassword(true);
    setSecureConfirmPassword(true);
  };

  const handleTabChange = (tab: 'signup' | 'login') => {
    setActiveTab(tab);
    resetForm();
  };

  const resendVerificationEmail = async (email: string) => {
    try {
      setLoading(true);
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email,
      });

      if (error) throw error;

      Alert.alert(
        'Verification Email Sent',
        'Please check your inbox and spam folder for the verification link.'
      );
    } catch (error: any) {
      Alert.alert('Error', 'Failed to send verification email. Please try again.');
    } finally {
        setLoading(false);
    }
  };

  const handleSignUp = async () => {
    if (loading) return;
    
    if (!validateForm()) {
      Alert.alert('Validation Error', 'Please fix the errors before submitting.');
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.signUp({
        email: form.email.trim(),
        password: form.password,
        options: {
          data: {
            first_name: form.firstName.trim(),
            last_name: form.lastName.trim(),
            dob: form.dob.toISOString().split('T')[0],
          },
          emailRedirectTo: 'your-app-scheme://auth/callback', 
        },
      });

      if (error) throw error;

      Alert.alert(
        'Account Created Successfully',
        'Please check your email to verify your account before logging in.',
        [
          {
            text: 'OK',
            onPress: () => {
              setForm(prev => ({ ...initialFormState, email: prev.email, password: '', confirmPassword: '' })); 
              setErrors(initialErrors);
              handleTabChange('login');
            }
          }
        ]
      );
    } catch (error: any) {
      console.error('Signup error:', error);
      Alert.alert(
        'Signup Failed',
        error.message || 'An unexpected error occurred. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    if (loading) return;
    
    const loginErrors: FormErrors = {};
    loginErrors.email = validateField('email', form.email);
    loginErrors.password = validateField('password', form.password);

    const finalLoginErrors = Object.keys(loginErrors).reduce((acc, key) => {
        if (loginErrors[key as keyof FormErrors]) {
            acc[key as keyof FormErrors] = loginErrors[key as keyof FormErrors];
        }
        return acc;
    }, {} as FormErrors);

    setErrors(finalLoginErrors);

    if (Object.keys(finalLoginErrors).length > 0) {
      Alert.alert('Validation Error', 'Please enter a valid email and password.');
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: form.email.trim(), 
        password: form.password,
      });

      if (error) throw error;

      if (data.user && !data.user.email_confirmed_at) {
      }

      Alert.alert('Login Successful', 'Welcome back!');
      resetForm();
      router.replace('/teacherDashboard');
    } catch (error: any) {
      console.error('Login error:', error);
      
      let errorMessage = error.message;

      if (error.message.toLowerCase().includes('invalid login credentials')) {
        errorMessage = 'Invalid email or password. Please check your credentials.';
      } else if (error.message.toLowerCase().includes('email not confirmed') || error.message.toLowerCase().includes('not verified')) {
        Alert.alert(
          'Email Not Verified',
          'Please verify your email before logging in. Check your inbox for the verification link.',
          [
            {
              text: 'Resend Verification',
              onPress: () => resendVerificationEmail(form.email.trim())
            },
            {
              text: 'OK',
              style: 'default'
            }
          ]
        );
        return; 
      }

      Alert.alert('Login Failed', errorMessage);
      
      setForm(prev => ({ ...prev, password: '' })); 
    } finally {
      setLoading(false);
    }
  };

  const isLogin = activeTab === 'login';

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView 
          style={styles.keyboardAvoid}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView 
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.heading}>
              {isLogin ? 'Welcome Back' : 'Get Started Now'}
            </Text>
            <Text style={styles.subtext}>
              {isLogin ? 'Time to take exam' : 'Create an account to explore the fun of exam'}
            </Text>

            <View style={styles.tabRow}>
              <TouchableOpacity
                style={[styles.tab, isLogin && styles.tabActive]}
                onPress={() => handleTabChange('login')}
                disabled={loading}
              >
                <Text style={[styles.tabText, isLogin && styles.tabTextActive]}>
                  Login
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tab, !isLogin && styles.tabActive]}
                onPress={() => handleTabChange('signup')}
                disabled={loading}
              >
                <Text style={[styles.tabText, !isLogin && styles.tabTextActive]}>
                  Sign Up
                </Text>
              </TouchableOpacity>
            </View>

            {activeTab === 'signup' && (
              <>
                <View style={styles.row}>
                  <View style={styles.halfInputContainer}>
                    <TextInput
                      style={[styles.inputHalf, errors.firstName && styles.inputError]}
                      placeholder="First Name"
                      value={form.firstName}
                      onChangeText={(val) => handleChange('firstName', val)}
                      editable={!loading}
                    />
                    {errors.firstName ? <Text style={styles.errorText}>{errors.firstName}</Text> : null}
                  </View>
                  <View style={styles.halfInputContainer}>
                    <TextInput
                      style={[styles.inputHalf, errors.lastName && styles.inputError]}
                      placeholder="Last Name"
                      value={form.lastName}
                      onChangeText={(val) => handleChange('lastName', val)}
                      editable={!loading}
                    />
                    {errors.lastName ? <Text style={styles.errorText}>{errors.lastName}</Text> : null}
                  </View>
                </View>

                <View style={styles.inputContainer}>
                  <TextInput
                    style={[styles.input, errors.email && styles.inputError]}
                    placeholder="Email"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                    textContentType="emailAddress"
                    value={form.email}
                    onChangeText={(val) => handleChange('email', val)}
                    editable={!loading}
                  />
                  {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}
                </View>

                <View style={styles.inputContainer}>
                  <TouchableOpacity onPress={() => setShowDatePicker(true)} disabled={loading}>
                    <TextInput
                      style={[styles.input, errors.dob && styles.inputError]}
                      placeholder="Date of Birth"
                      editable={false}
                      value={form.dob.toLocaleDateString()}
                    />
                  </TouchableOpacity>
                  {errors.dob ? <Text style={styles.errorText}>{errors.dob}</Text> : null}
                  
                  {showDatePicker && (
                    <DateTimePicker
                      mode="date"
                      value={form.dob}
                      maximumDate={new Date(new Date().setFullYear(new Date().getFullYear() - 13))}
                      minimumDate={new Date(new Date().setFullYear(new Date().getFullYear() - 100))}
                      onChange={(event, date) => {
                        setShowDatePicker(false);
                        if (date) handleChange('dob', date);
                      }}
                    />
                  )}
                </View>

                <View style={styles.inputContainer}>
                  <View style={styles.passwordContainer}>
                    <TextInput
                      style={[styles.input, styles.inputWithIcon, errors.password && styles.inputError]}
                      placeholder="Password (Min 6 chars)"
                      secureTextEntry={securePassword}
                      value={form.password}
                      onChangeText={(val) => handleChange('password', val)}
                      textContentType="newPassword"
                      autoComplete="password-new"
                      editable={!loading}
                    />
                    <TouchableOpacity
                      onPress={() => setSecurePassword(!securePassword)}
                      style={styles.iconInside}
                      disabled={loading}
                    >
                      <Feather name={securePassword ? 'eye-off' : 'eye'} size={18} color="#000" />
                    </TouchableOpacity>
                  </View>
                  {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}
                </View>

                <View style={styles.inputContainer}>
                  <View style={styles.passwordContainer}>
                    <TextInput
                      style={[styles.input, styles.inputWithIcon, errors.confirmPassword && styles.inputError]}
                      placeholder="Confirm Password"
                      secureTextEntry={secureConfirmPassword}
                      value={form.confirmPassword}
                      onChangeText={(val) => handleChange('confirmPassword', val)}
                      textContentType="newPassword"
                      autoComplete="password-new"
                      editable={!loading}
                    />
                    <TouchableOpacity
                      onPress={() => setSecureConfirmPassword(!secureConfirmPassword)}
                      style={styles.iconInside}
                      disabled={loading}
                    >
                      <Feather name={secureConfirmPassword ? 'eye-off' : 'eye'} size={18} color="#000" />
                    </TouchableOpacity>
                  </View>
                  {errors.confirmPassword ? <Text style={styles.errorText}>{errors.confirmPassword}</Text> : null}
                </View>
                
                <TouchableOpacity 
                  style={[styles.button, loading && styles.buttonDisabled]} 
                  onPress={handleSignUp} 
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={styles.buttonText}>Sign Up</Text>
                  )}
                </TouchableOpacity>
              </>
            )}

            {activeTab === 'login' && (
              <>
                <View style={styles.inputContainer}>
                  <TextInput
                    style={[styles.input, errors.email && styles.inputError]}
                    placeholder="Email"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                    textContentType="emailAddress"
                    value={form.email}
                    onChangeText={(val) => handleChange('email', val)}
                    editable={!loading}
                  />
                  {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}
                </View>

                <View style={styles.inputContainer}>
                  <View style={styles.passwordContainer}>
                    <TextInput
                      style={[styles.input, styles.inputWithIcon, errors.password && styles.inputError]}
                      placeholder="Password"
                      secureTextEntry={securePassword}
                      value={form.password}
                      onChangeText={(val) => handleChange('password', val)}
                      textContentType="password"
                      autoComplete="current-password"
                      editable={!loading}
                    />
                    <TouchableOpacity
                      onPress={() => setSecurePassword(!securePassword)}
                      style={styles.iconInside}
                      disabled={loading}
                    >
                      <Feather name={securePassword ? 'eye-off' : 'eye'} size={18} color="#000" />
                    </TouchableOpacity>
                  </View>
                  {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}
                </View>

                <TouchableOpacity 
                  style={[styles.button, loading && styles.buttonDisabled]} 
                  onPress={handleLogin} 
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={styles.buttonText}>Login</Text>
                  )}
                </TouchableOpacity>
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FF4136',
  },
  keyboardAvoid: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    padding: 24,
    paddingTop: 60,
    justifyContent: 'center',
  },
  heading: {
    fontSize: 40,
    fontWeight: 'bold',
    color: '#000',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtext: {
    textAlign: 'center',
    color: '#000',
    marginBottom: 24,
    fontSize: 16,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#ff6b6b',
    borderRadius: 12,
    marginBottom: 16, // Adjusted gap
    overflow: 'hidden',
    padding: 4,
  },
  tab: {
    flex: 1,
    padding: 12,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabActive: {
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  tabText: {
    fontWeight: '600',
    fontSize: 16,
    color: '#000',
  },
  tabTextActive: {
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12, // Added vertical gap here
  },
  halfInputContainer: {
    width: '48%',
  },
  inputContainer: {
    marginBottom: 12, // Adjusted gap
  },
  input: {
    backgroundColor: '#FFB6B6',
    padding: 16,
    borderRadius: 12,
    fontSize: 16,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  inputHalf: {
    backgroundColor: '#FFB6B6',
    padding: 16,
    borderRadius: 12,
    fontSize: 16,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  inputError: {
    borderColor: '#ff4757',
    backgroundColor: '#FFD1D1',
  },
  passwordContainer: {
    position: 'relative',
  },
  inputWithIcon: {
    paddingRight: 50,
  },
  iconInside: {
    position: 'absolute',
    right: 16,
    top: 16,
    height: 24,
    width: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  button: {
    backgroundColor: '#000',
    padding: 18,
    borderRadius: 12,
    marginTop: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
  errorText: {
    color: '#ff4757',
    fontSize: 12,
    marginTop: 4,
    marginLeft: 4,
    fontWeight: '500',
  },
  forgotPassword: {
    marginTop: 16,
    alignItems: 'center',
    padding: 12,
  },
  forgotPasswordText: {
    color: '#000',
    fontWeight: '600',
    fontSize: 14,
    textDecorationLine: 'underline',
  },
});