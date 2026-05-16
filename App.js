import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  SafeAreaView,
  Modal,
  FlatList,
  ActivityIndicator,
  Animated,
  Platform,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import axios from 'axios';
import QRCode from 'react-native-qrcode-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';

const API_URL = 'https://dl-wqc1.onrender.com/api';

const api = axios.create({ baseURL: API_URL });

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('token');
  if (token) config.headers['x-auth-token'] = token;
  return config;
});

export default function App() {
  const [screen, setScreen] = useState('splash');
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);

  // Splash animation
  const fadeAnim = new Animated.Value(0);
  const scaleAnim = new Animated.Value(0.8);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Register fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);

  // Bus search
  const [qrInput, setQrInput] = useState('');
  const [busNumberInput, setBusNumberInput] = useState('');
  const [selectedBus, setSelectedBus] = useState(null);

  // Booking
  const [startPoint, setStartPoint] = useState('');
  const [endPoint, setEndPoint] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [totalFare, setTotalFare] = useState(0);

  // Modals
  const [showStartModal, setShowStartModal] = useState(false);
  const [showEndModal, setShowEndModal] = useState(false);
  const [showBusSuccessModal, setShowBusSuccessModal] = useState(false);
  const [newlyAddedBus, setNewlyAddedBus] = useState(null);

  // Tickets
  const [myTickets, setMyTickets] = useState([]);
  const [currentTicket, setCurrentTicket] = useState(null);

  // QR Scanner
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);

  // Admin Buses List
  const [myBuses, setMyBuses] = useState([]);
  const [selectedAdminBus, setSelectedAdminBus] = useState(null);

  // Admin Add Bus
  const [busNumber, setBusNumber] = useState('');
  const [routeFrom, setRouteFrom] = useState('');
  const [routeTo, setRouteTo] = useState('');
  const [stops, setStops] = useState([]);
  const [newStop, setNewStop] = useState('');
  const [fares, setFares] = useState({});

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 1500, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, friction: 8, useNativeDriver: true }),
    ]).start();

    const timer = setTimeout(() => setScreen('roleSelect'), 2500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const loadUser = async () => {
      try {
        const token = await AsyncStorage.getItem('token');
        const savedUser = await AsyncStorage.getItem('user');
        if (token && savedUser) {
          const parsed = JSON.parse(savedUser);
          setUser(parsed);
          setScreen(parsed.role === 'admin' ? 'admin' : 'userHome');
          if (parsed.role !== 'admin') fetchMyTickets();
          if (parsed.role === 'admin') fetchMyBuses();
        }
      } catch (e) {
        console.log('Load user error:', e);
      }
    };
    loadUser();
  }, []);

  const fetchMyBuses = async () => {
    try {
      const res = await api.get('/bus');
      setMyBuses(res.data || []);
    } catch (err) {
      console.log('Failed to fetch buses:', err);
    }
  };

  const handleLogin = async (role) => {
    if (!loginEmail.trim() || !loginPassword.trim()) return Alert.alert('Error', 'Email and password required');
    setLoading(true);
    try {
      const res = await axios.post(`${API_URL}/auth/login`, { email: loginEmail, password: loginPassword });
      await AsyncStorage.setItem('token', res.data.token);
      await AsyncStorage.setItem('user', JSON.stringify(res.data.user));
      setUser(res.data.user);
      const nextScreen = res.data.user.role === 'admin' ? 'admin' : 'userHome';
      setScreen(nextScreen);
      if (res.data.user.role !== 'admin') fetchMyTickets();
      if (res.data.user.role === 'admin') fetchMyBuses();
      Alert.alert('Success', `Welcome back, ${res.data.user.name}!`);
      setLoginEmail(''); setLoginPassword('');
    } catch (err) {
      Alert.alert('Login Failed', err.response?.data?.msg || 'Invalid credentials');
    }
    setLoading(false);
  };

  const handleRegister = async (role) => {
    if (!regName.trim() || !regEmail.trim() || !regPhone.trim() || !regPassword.trim()) {
      return Alert.alert('Error', 'All fields required');
    }
    setLoading(true);
    try {
      const res = await axios.post(`${API_URL}/auth/register`, {
        name: regName,
        email: regEmail,
        phone: regPhone,
        password: regPassword,
        role,
      });
      await AsyncStorage.setItem('token', res.data.token);
      const userData = { ...res.data.user };
      await AsyncStorage.setItem('user', JSON.stringify(userData));
      setUser(userData);
      const nextScreen = userData.role === 'admin' ? 'admin' : 'userHome';
      setScreen(nextScreen);
      Alert.alert('Success', `Registered successfully as ${role}!`);
      setRegName(''); setRegEmail(''); setRegPhone(''); setRegPassword('');
    } catch (err) {
      Alert.alert('Registration Failed', err.response?.data?.msg || 'Failed');
    }
    setLoading(false);
  };

  const logout = async () => {
    await AsyncStorage.multiRemove(['token', 'user']);
    setUser(null);
    setScreen('roleSelect');
  };

  const fetchMyTickets = async () => {
    try {
      const res = await api.get('/ticket/my');
      setMyTickets(res.data || []);
    } catch (err) {
      console.log('Failed to fetch tickets');
    }
  };

  const findBus = async (type, scannedCode = null) => {
    setLoading(true);
    try {
      let bus;
      let param = scannedCode || qrInput.trim();

      if (type === 'qr') {
        if (!param) throw new Error('QR code is required');
        const res = await api.get(`/bus/${param}`);
        bus = res.data;
      } else {
        const res = await api.get('/bus');
        bus = res.data.find(b => b.busNumber.toLowerCase().includes(busNumberInput.trim().toLowerCase()));
      }

      if (bus) {
        setSelectedBus(bus);
        setStartPoint('');
        setEndPoint('');
        setQuantity('1');
        setScreen('busDetails');
      } else {
        Alert.alert('Not Found', 'No matching bus found');
      }
    } catch (err) {
      let message = 'Failed to find bus';
      if (err.response) {
        if (err.response.status === 404) {
          message = 'Invalid or fake QR code - no bus found';
        } else if (err.response.status === 500) {
          message = 'Server error, please try again later';
        } else {
          message = err.response.data?.msg || 'Unknown error';
        }
      } else {
        message = err.message || 'Network error';
      }
      Alert.alert('Error', message);
    }
    setLoading(false);
  };
const bookTicket = async () => {
  if (!startPoint || !endPoint) {
    return Alert.alert('Error', 'Please select both start and end points');
  }

  // Removed strict direction check — allow both ways
  // You can add distance-based logic later if needed

  const startStop = selectedBus.stops.find(s => s.name === startPoint);
  const endStop = selectedBus.stops.find(s => s.name === endPoint);

  if (!startStop || !endStop) {
    return Alert.alert('Error', 'Selected stops not found in route');
  }

  const qty = parseInt(quantity);
  if (isNaN(qty) || qty < 1) {
    return Alert.alert('Error', 'Invalid passenger count');
  }

  const fareKey = `${startPoint}-${endPoint}`;
  let farePerPassenger = selectedBus.fares?.[fareKey] || 0;

  // If no fare found in forward direction, try reverse key (optional fallback)
  if (farePerPassenger === 0) {
    const reverseKey = `${endPoint}-${startPoint}`;
    farePerPassenger = selectedBus.fares?.[reverseKey] || 0;
  }

  if (farePerPassenger <= 0) {
    return Alert.alert('Error', `No fare defined for ${startPoint} → ${endPoint}`);
  }

  const calculatedFare = farePerPassenger * qty;

  setLoading(true);
  try {
    const res = await api.post('/ticket', {
      busId: selectedBus._id,
      busNumber: selectedBus.busNumber,
      from: startPoint,
      to: endPoint,
      quantity: qty,
    });

    setCurrentTicket(res.data);
    setTotalFare(calculatedFare);
    setScreen('confirmation');
  } catch (err) {
    Alert.alert('Booking Failed', err.response?.data?.msg || 'Error');
  }
  setLoading(false);
};

  const completePayment = async () => {
    setLoading(true);
    try {
      await api.post(`/ticket/pay/${currentTicket._id}`);
      Alert.alert('Success', 'Payment completed!');
      setScreen('paymentSuccess');
      fetchMyTickets();
    } catch (err) {
      Alert.alert('Payment Failed', 'Payment failed');
    }
    setLoading(false);
  };

  const addStop = () => {
    const stop = newStop.trim().toUpperCase();
    if (!stop) return Alert.alert('Error', 'Enter a stop name');
    if (stops.some(s => s.name === stop)) return Alert.alert('Error', 'Stop already added');
    setStops([...stops, { name: stop, kmFromStart: 0 }]);
    setNewStop('');
  };

  const deleteStop = (stopName) => {
    setStops(stops.filter(s => s.name !== stopName));
  };

  const updateFare = (from, to, value) => {
    const key = `${from}-${to}`;
    setFares(prev => ({ ...prev, [key]: parseFloat(value) || 0 }));
  };

  const addBus = async () => {
    if (!busNumber.trim() || !routeFrom.trim() || !routeTo.trim() || stops.length < 2) {
      return Alert.alert('Error', 'Please fill all required fields and add at least 2 stops');
    }
    setLoading(true);
    try {
      const qrValue = `QR-${busNumber.trim().replace(/\s+/g, '-')}-${Date.now()}`;
      const res = await api.post('/bus', {
        busNumber: busNumber.trim(),
        routeFrom: routeFrom.trim(),
        routeTo: routeTo.trim(),
        stops,
        fares,
        qrValue,
      });
      setNewlyAddedBus(res.data.bus || res.data);
      setShowBusSuccessModal(true);
      setBusNumber('');
      setRouteFrom('');
      setRouteTo('');
      setStops([]);
      setFares({});
      fetchMyBuses();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.msg || 'Failed to add bus');
    }
    setLoading(false);
  };

  const verifyTicket = async (qrValue) => {
    try {
      const res = await api.post('/ticket/verify', { identifier: qrValue });
      const ticket = res.data.ticket || {};

      Alert.alert(
        'Ticket Verification',
        ticket.id
          ? `Ticket Verified!\n\n` +
              `Ticket ID: ${ticket.id}\n` +
              `Bus: ${ticket.busNumber}\n` +
              `Route: ${ticket.from} → ${ticket.to}\n` +
              `Passengers: ${ticket.quantity || 1}\n` +
              `Fare: ₹${ticket.fare}\n` +
              `Status: ${ticket.status}`
          : res.data.msg || 'Ticket verified!'
      );
    } catch (err) {
      const msg = err.response?.data?.msg || 'Invalid or fake ticket QR code';
      Alert.alert('Verification Failed', msg);
    }
  };

  const Navbar = ({ title }) => (
    <View style={styles.navbar}>
      <Text style={styles.navbarTitle}>{title}</Text>
      <View style={styles.navRight}>
        {user?.role === 'user' && (
          <TouchableOpacity onPress={() => setScreen('myTickets')}>
            <Text style={styles.navLink}>My Tickets</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={logout}>
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // ──────────────────────────────────────── SCREENS ────────────────────────────────────────

  if (screen === 'splash') {
    return (
      <SafeAreaView style={styles.splashContainer}>
        <Animated.View style={{ opacity: fadeAnim, transform: [{ scale: scaleAnim }] }}>
          <Text style={styles.splashTitle}>Bus Ticket Booking</Text>
          <Text style={styles.splashSubtitle}>Fast • Secure • Convenient</Text>
        </Animated.View>
      </SafeAreaView>
    );
  }

  if (screen === 'roleSelect') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerContent}>
          <Text style={styles.welcomeTitle}>Welcome</Text>
          <Text style={styles.welcomeSubtitle}>Choose your account type</Text>

          <TouchableOpacity style={styles.roleButton} onPress={() => setScreen('userLogin')}>
            <Text style={styles.roleButtonText}>User Login</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.roleButton} onPress={() => setScreen('adminLogin')}>
            <Text style={styles.roleButtonText}>Admin Login</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.roleButton} onPress={() => setScreen('userRegister')}>
            <Text style={styles.roleButtonText}>User Register</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.roleButton} onPress={() => setScreen('adminRegister')}>
            <Text style={styles.roleButtonText}>Admin Register</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (screen === 'userLogin' || screen === 'adminLogin') {
    const isAdmin = screen === 'adminLogin';
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingTop: 40 }}
        >
          <View style={styles.loginCard}>
            <Text style={styles.title}>{isAdmin ? 'Admin Login' : 'User Login'}</Text>

            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Email"
                value={loginEmail}
                onChangeText={setLoginEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                blurOnSubmit={false}
              />
            </View>

            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Password"
                value={loginPassword}
                onChangeText={setLoginPassword}
                secureTextEntry={!showLoginPass}
                returnKeyType="done"
                blurOnSubmit={true}
              />
              <TouchableOpacity
                style={styles.eyeIcon}
                onPress={() => setShowLoginPass(!showLoginPass)}
              >
                <Ionicons name={showLoginPass ? 'eye-off' : 'eye'} size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.btnPrimary} onPress={() => handleLogin(isAdmin ? 'admin' : 'user')} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Login</Text>}
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setScreen('roleSelect')}>
              <Text style={styles.backText}>Back to Selection</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (screen === 'userRegister' || screen === 'adminRegister') {
    const isAdmin = screen === 'adminRegister';
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingTop: 40 }}
        >
          <View style={styles.loginCard}>
            <Text style={styles.title}>{isAdmin ? 'Admin Registration' : 'User Registration'}</Text>

            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Full Name"
                value={regName}
                onChangeText={setRegName}
                returnKeyType="next"
                blurOnSubmit={false}
              />
            </View>

            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Email"
                value={regEmail}
                onChangeText={setRegEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                blurOnSubmit={false}
              />
            </View>

            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Phone Number"
                value={regPhone}
                onChangeText={setRegPhone}
                keyboardType="phone-pad"
                returnKeyType="next"
                blurOnSubmit={false}
              />
            </View>

            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Password"
                value={regPassword}
                onChangeText={setRegPassword}
                secureTextEntry={!showRegPass}
                returnKeyType="done"
                blurOnSubmit={true}
              />
              <TouchableOpacity
                style={styles.eyeIcon}
                onPress={() => setShowRegPass(!showRegPass)}
              >
                <Ionicons name={showRegPass ? 'eye-off' : 'eye'} size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.btnPrimary} onPress={() => handleRegister(isAdmin ? 'admin' : 'user')} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Register</Text>}
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setScreen('roleSelect')}>
              <Text style={styles.backText}>Back to Selection</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (screen === 'userHome') {
    return (
      <SafeAreaView style={styles.container}>
        <Navbar title="Find Your Bus" />
        <ScrollView
          style={{ padding: 20 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Search Bus</Text>

            <Text style={styles.sectionLabel}>By QR Code</Text>
            <TouchableOpacity style={styles.btnPrimary} onPress={() => setScreen('qrScanner')}>
              <Text style={styles.btnText}>Scan QR Code</Text>
            </TouchableOpacity>

            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Or paste QR value manually (optional)"
                value={qrInput}
                onChangeText={setQrInput}
                returnKeyType="search"
              />
            </View>
            <TouchableOpacity style={styles.btnPrimary} onPress={() => findBus('qr')}>
              <Text style={styles.btnText}>Find by QR (Manual)</Text>
            </TouchableOpacity>

            <View style={{ height: 1, backgroundColor: '#ddd', marginVertical: 20 }} />

            <Text style={styles.sectionLabel}>By Bus Number</Text>
            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Enter bus number (e.g. TN37 AB 1234)"
                value={busNumberInput}
                onChangeText={setBusNumberInput}
                returnKeyType="search"
              />
            </View>
            <TouchableOpacity style={styles.btnPrimary} onPress={() => findBus('bus')}>
              <Text style={styles.btnText}>Find by Bus Number</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (screen === 'qrScanner' || screen === 'verifyScanner') {
    const isVerify = screen === 'verifyScanner';

    if (!permission) return <View style={styles.center}><ActivityIndicator size="large" color="#0d6efd" /></View>;

    if (!permission.granted) {
      return (
        <SafeAreaView style={styles.container}>
          <View style={styles.center}>
            <Text style={styles.hint}>Camera permission required for QR scanning</Text>
            <TouchableOpacity style={styles.btnPrimary} onPress={requestPermission}>
              <Text style={styles.btnText}>Grant Camera Access</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }

    return (
      <SafeAreaView style={styles.container}>
        <Navbar title={isVerify ? 'Verify Ticket QR' : 'Scan Bus QR'} />

        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => {
            if (scanned) return;
            setScanned(true);

            if (isVerify) {
              verifyTicket(data);
            } else {
              findBus('qr', data);
            }

            setTimeout(() => {
              setScanned(false);
              if (!isVerify) {
                // Redirect already handled in findBus
              } else {
                setScreen('admin');
              }
            }, 1800);
          }}
        />

        <View style={styles.scannerOverlay}>
          <View style={styles.scannerFrame} />
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={() => {
              setScanned(false);
              setScreen(isVerify ? 'admin' : 'userHome');
            }}
          >
            <Text style={styles.btnText}>Cancel Scan</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (screen === 'busDetails') {
    return (
      <SafeAreaView style={styles.container}>
        <Navbar title="Bus Details" />
        <ScrollView
          style={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <Text style={styles.busName}>{selectedBus.busNumber}</Text>
            <Text style={{ marginBottom: 16 }}>Route: {selectedBus.routeFrom} → {selectedBus.routeTo}</Text>

            <Text style={styles.label}>Starting Point</Text>
            <TouchableOpacity style={styles.selectBox} onPress={() => setShowStartModal(true)}>
              <Text style={startPoint ? styles.selectedText : styles.placeholderText}>
                {startPoint || 'Tap to select start'}
              </Text>
            </TouchableOpacity>

            <Text style={styles.label}>Ending Point</Text>
            <TouchableOpacity style={styles.selectBox} onPress={() => setShowEndModal(true)}>
              <Text style={endPoint ? styles.selectedText : styles.placeholderText}>
                {endPoint || 'Tap to select end'}
              </Text>
            </TouchableOpacity>

            <Text style={styles.label}>Number of Passengers</Text>
            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                value={quantity}
                onChangeText={setQuantity}
                keyboardType="numeric"
                placeholder="1"
                returnKeyType="done"
              />
            </View>

            <TouchableOpacity style={styles.btnSuccess} onPress={bookTicket} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Book Ticket</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>

        <Modal visible={showStartModal} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Select Starting Point</Text>
              <FlatList
                data={selectedBus.stops}
                keyExtractor={(item) => item.name}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.modalItem}
                    onPress={() => {
                      setStartPoint(item.name);
                      setShowStartModal(false);
                    }}
                  >
                    <Text>{item.name}</Text>
                  </TouchableOpacity>
                )}
              />
              <TouchableOpacity style={styles.closeBtn} onPress={() => setShowStartModal(false)}>
                <Text style={styles.closeText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <Modal visible={showEndModal} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>Select Ending Point</Text>
              <FlatList
                data={selectedBus.stops}
                keyExtractor={(item) => item.name}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.modalItem}
                    onPress={() => {
                      setEndPoint(item.name);
                      setShowEndModal(false);
                    }}
                  >
                    <Text>{item.name}</Text>
                  </TouchableOpacity>
                )}
              />
              <TouchableOpacity style={styles.closeBtn} onPress={() => setShowEndModal(false)}>
                <Text style={styles.closeText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  if (screen === 'confirmation') {
    return (
      <SafeAreaView style={styles.container}>
        <Navbar title="Confirm Booking" />
        <ScrollView keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.title}>Booking Summary</Text>
            <Text>Bus: {selectedBus.busNumber}</Text>
            <Text>From: {startPoint} → To: {endPoint}</Text>
            <Text>Passengers: {quantity}</Text>
            <Text style={styles.fare}>Total Amount: ₹{totalFare}</Text>

            <TouchableOpacity style={styles.btnPrimary} onPress={completePayment} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Proceed to Payment</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (screen === 'payment') {
    return (
      <SafeAreaView style={styles.container}>
        <Navbar title="Payment" />
        <ScrollView keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.title}>Pay ₹{totalFare}</Text>
            <Text style={styles.hint}>Mock Payment Screen</Text>
            <Text style={styles.hint}>Use test card: 4242 4242 4242 4242</Text>

            <TouchableOpacity style={styles.btnSuccess} onPress={completePayment} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Pay Now (Mock)</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (screen === 'paymentSuccess') {
    return (
      <SafeAreaView style={styles.container}>
        <Navbar title="Payment Success" />
        <ScrollView keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.successTitle}>🎉 Payment Successful!</Text>
            <View style={styles.qrContainer}>
              <QRCode value={currentTicket?._id || 'demo-ticket'} size={160} />
            </View>
            <Text style={styles.ticketDetail}>Ticket ID: {currentTicket?._id}</Text>
            <Text style={styles.ticketDetail}>Bus: {currentTicket?.busNumber}</Text>
            <Text style={styles.ticketDetail}>Journey: {currentTicket?.from} → {currentTicket?.to}</Text>
            <Text style={styles.ticketFare}>Paid: ₹{currentTicket?.fare}</Text>
            <TouchableOpacity style={styles.btnPrimary} onPress={() => setScreen('userHome')}>
              <Text style={styles.btnText}>Back to Home</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (screen === 'myTickets') {
    return (
      <SafeAreaView style={styles.container}>
        <Navbar title="My Tickets" />
        <ScrollView
          style={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          {myTickets.length === 0 ? (
            <Text style={styles.noTickets}>No tickets booked yet</Text>
          ) : (
            myTickets.map((ticket) => (
              <View key={ticket._id} style={styles.ticketCard}>
                <Text style={styles.ticketBus}>{ticket.busNumber}</Text>
                <Text>{ticket.from} → {ticket.to}</Text>
                <Text style={styles.ticketAmount}>₹{ticket.fare} • {ticket.quantity || 1} passenger(s)</Text>
                <Text style={styles.ticketId}>Ticket ID: {ticket._id}</Text>
                <Text style={styles.ticketId}>Payment ID: {ticket.paymentId || 'Pending'}</Text>
                <Text style={[styles.statusText, { color: ticket.status === 'Paid' ? '#198754' : '#dc3545' }]}>
                  Status: {ticket.status || 'Pending'}
                </Text>

                {ticket.status === 'Pending' && (
                  <TouchableOpacity
                    style={styles.btnPrimary}
                    onPress={() => {
                      setCurrentTicket(ticket);
                      setTotalFare(ticket.fare);
                      setScreen('payment');
                    }}
                  >
                    <Text style={styles.btnText}>Pay Now</Text>
                  </TouchableOpacity>
                )}

                <View style={styles.qrContainerSmall}>
                  <QRCode value={ticket._id} size={100} />
                </View>
              </View>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (screen === 'admin') {
    return (
      <SafeAreaView style={styles.container}>
        <Navbar title="Admin Dashboard" />
        <ScrollView
          style={styles.scroll}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled={true}
        >
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Add New Bus</Text>

            <TouchableOpacity
              style={[styles.btnPrimary, { backgroundColor: '#6c757d', marginBottom: 16 }]}
              onPress={() => {
                setBusNumber('TN37 AB 1234');
                setRouteFrom('Dharapuram');
                setRouteTo('Erode');
                setStops([
                  { name: 'DHARAPURAM', kmFromStart: 0 },
                  { name: 'KANGEYAM', kmFromStart: 30 },
                  { name: 'PERUNDURAI', kmFromStart: 70 },
                  { name: 'ERODE', kmFromStart: 100 },
                ]);
                setFares({
                  'DHARAPURAM-KANGEYAM': 50,
                  'DHARAPURAM-PERUNDURAI': 100,
                  'DHARAPURAM-ERODE': 150,
                  'KANGEYAM-PERUNDURAI': 50,
                  'KANGEYAM-ERODE': 100,
                  'PERUNDURAI-ERODE': 50,
                });
                Alert.alert('Sample Filled', 'Dharapuram → Erode with Kangeyam & Perundurai');
              }}
            >
              <Text style={styles.btnText}>Fill Sample (Dharapuram → Erode)</Text>
            </TouchableOpacity>

            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Bus Number (e.g., TN37 AB 1234)"
                value={busNumber}
                onChangeText={setBusNumber}
                returnKeyType="next"
                blurOnSubmit={false}
              />
            </View>

            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Route From"
                value={routeFrom}
                onChangeText={setRouteFrom}
                returnKeyType="next"
                blurOnSubmit={false}
              />
            </View>

            <View style={styles.inputWrapper}>
              <TextInput
                style={styles.input}
                placeholder="Route To"
                value={routeTo}
                onChangeText={setRouteTo}
                returnKeyType="next"
                blurOnSubmit={false}
              />
            </View>

            <Text style={styles.sectionLabel}>Add Stops</Text>
            <View style={styles.row}>
              <View style={[styles.inputWrapper, { flex: 1 }]}>
                <TextInput
                  style={styles.input}
                  placeholder="Stop Name (e.g., Kangeyam)"
                  value={newStop}
                  onChangeText={setNewStop}
                  returnKeyType="done"
                  blurOnSubmit={false}
                />
              </View>
              <TouchableOpacity style={styles.btnSmall} onPress={addStop}>
                <Text style={styles.btnText}>Add</Text>
              </TouchableOpacity>
            </View>

            {stops.length > 0 && (
              <View style={{ marginVertical: 12 }}>
                {stops.map((stop) => (
                  <View key={stop.name} style={styles.listItem}>
                    <Text style={styles.listItemText}>{stop.name}</Text>
                    <TouchableOpacity onPress={() => deleteStop(stop.name)}>
                      <Text style={styles.deleteText}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            {stops.length >= 2 && (
              <>
                <Text style={styles.sectionLabel}>Set Fares between Stops (₹)</Text>
                {stops.map((from, i) =>
                  stops.slice(i + 1).map((to) => (
                    <View key={`${from.name}-${to.name}`} style={styles.row}>
                      <Text style={styles.fareLabel}>{from.name} → {to.name}</Text>
                      <View style={styles.inputWrapper}>
                        <TextInput
                          style={[styles.input, { width: 100 }]}
                          keyboardType="numeric"
                          placeholder="0"
                          onChangeText={(val) => updateFare(from.name, to.name, val)}
                          returnKeyType="done"
                        />
                      </View>
                    </View>
                  ))
                )}
              </>
            )}

            <TouchableOpacity style={styles.btnPrimary} onPress={addBus} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Add Bus</Text>}
            </TouchableOpacity>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>My Added Buses</Text>
            {myBuses.length === 0 ? (
              <Text style={{ textAlign: 'center', color: '#666', marginTop: 20 }}>
                No buses added yet
              </Text>
            ) : (
              myBuses.map((bus) => (
                <TouchableOpacity
                  key={bus._id}
                  style={styles.busListItem}
                  onPress={() => setSelectedAdminBus(bus)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.busListTitle}>{bus.busNumber}</Text>
                    <Text>{bus.routeFrom} → {bus.routeTo}</Text>
                    <Text style={{ color: '#666' }}>{bus.stops?.length || 0} stops</Text>
                  </View>
                  <View style={{ alignItems: 'center' }}>
                    <QRCode value={bus.qrValue} size={60} />
                  </View>
                </TouchableOpacity>
              ))
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Verify Ticket</Text>
            <TouchableOpacity style={styles.btnPrimary} onPress={() => setScreen('verifyScanner')}>
              <Text style={styles.btnText}>Scan Ticket QR</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        <Modal visible={showBusSuccessModal} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={styles.successModalContent}>
              <Text style={styles.modalTitle}>Bus Added Successfully!</Text>

              {newlyAddedBus && (
                <>
                  <Text style={{ fontSize: 18, fontWeight: 'bold', marginVertical: 8 }}>
                    {newlyAddedBus.busNumber}
                  </Text>
                  <Text>{newlyAddedBus.routeFrom} → {newlyAddedBus.routeTo}</Text>
                  <Text style={{ color: '#666', marginBottom: 16 }}>
                    {newlyAddedBus.stops?.length || 0} stops
                  </Text>

                  <View style={styles.qrContainer}>
                    <QRCode value={newlyAddedBus.qrValue} size={180} />
                  </View>

                  <Text style={{ marginTop: 12, color: '#666' }}>
                    Screenshot or capture this QR code
                  </Text>
                </>
              )}

              <TouchableOpacity
                style={styles.btnPrimary}
                onPress={() => setShowBusSuccessModal(false)}
              >
                <Text style={styles.btnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <Modal visible={!!selectedAdminBus} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              {selectedAdminBus && (
                <>
                  <Text style={styles.modalTitle}>{selectedAdminBus.busNumber}</Text>
                  <Text style={{ marginVertical: 8 }}>
                    Route: {selectedAdminBus.routeFrom} → {selectedAdminBus.routeTo}
                  </Text>
                  <Text>Stops: {selectedAdminBus.stops?.length || 0}</Text>

                  <View style={styles.qrContainer}>
                    <QRCode value={selectedAdminBus.qrValue} size={180} />
                  </View>

                  <Text style={{ marginTop: 12, color: '#666' }}>
                    QR Code for this bus
                  </Text>
                </>
              )}

              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => setSelectedAdminBus(null)}
              >
                <Text style={styles.closeText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <Text style={{ textAlign: 'center', marginTop: 100, fontSize: 18 }}>
        Loading... or unknown screen
      </Text>
    </SafeAreaView>
  );
}

// ──────────────────────────────────────── STYLES ────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  splashContainer: { flex: 1, backgroundColor: '#0d6efd', justifyContent: 'center', alignItems: 'center' },
  splashTitle: { fontSize: 42, fontWeight: 'bold', color: 'white', marginBottom: 10 },
  splashSubtitle: { fontSize: 18, color: 'white', opacity: 0.9 },
  centerContent: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  welcomeTitle: { fontSize: 36, fontWeight: 'bold', marginBottom: 20 },
  welcomeSubtitle: { fontSize: 18, color: '#666', marginBottom: 40 },
  roleButton: { backgroundColor: '#0d6efd', padding: 20, borderRadius: 12, marginVertical: 12, width: '80%', alignItems: 'center' },
  roleButtonText: { color: 'white', fontSize: 20, fontWeight: '600' },
  loginCard: { padding: 24 },
  title: { fontSize: 28, fontWeight: 'bold', textAlign: 'center', marginBottom: 24 },
  inputWrapper: {
    marginBottom: 16,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ced4da',
    borderRadius: 8,
  },
  input: {
    padding: 14,
    fontSize: 16,
  },
  eyeIcon: {
    position: 'absolute',
    right: 16,
    top: '50%',
    transform: [{ translateY: -12 }],
  },
  btnPrimary: { backgroundColor: '#0d6efd', padding: 16, borderRadius: 8, alignItems: 'center', marginTop: 12 },
  btnSuccess: { backgroundColor: '#198754', padding: 16, borderRadius: 8, alignItems: 'center', marginTop: 16 },
  btnSmall: { backgroundColor: '#0d6efd', padding: 12, borderRadius: 8, marginLeft: 8, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  backText: { color: '#0d6efd', fontSize: 16, textAlign: 'center', marginTop: 20 },
  navbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#0d6efd',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 50 : 25,
    paddingBottom: 12,
  },
  navbarTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  navRight: { flexDirection: 'row', alignItems: 'center' },
  navLink: { color: '#fff', fontWeight: '600', marginRight: 20, fontSize: 16 },
  logoutText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  scroll: { flex: 1, padding: 16 },
  card: { backgroundColor: '#fff', padding: 20, borderRadius: 12, marginBottom: 16, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, elevation: 5 },
  cardTitle: { fontSize: 22, fontWeight: 'bold', marginBottom: 16 },
  sectionLabel: { fontSize: 16, fontWeight: '600', marginBottom: 8, marginTop: 12 },
  label: { fontSize: 16, fontWeight: '600', marginBottom: 8 },
  selectBox: { borderWidth: 1, borderColor: '#ced4da', padding: 14, borderRadius: 8, marginBottom: 16, backgroundColor: '#fff' },
  selectedText: { color: '#000' },
  placeholderText: { color: '#999' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: '#fff', width: '85%', borderRadius: 12, padding: 20, maxHeight: '80%' },
  successModalContent: { backgroundColor: '#fff', width: '90%', borderRadius: 16, padding: 24, alignItems: 'center' },
  modalTitle: { fontSize: 22, fontWeight: 'bold', marginBottom: 16, textAlign: 'center' },
  modalItem: { padding: 16, borderBottomWidth: 1, borderColor: '#eee' },
  closeBtn: { marginTop: 20, backgroundColor: '#0d6efd', padding: 14, borderRadius: 8, alignItems: 'center' },
  closeText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  busName: { fontSize: 24, fontWeight: 'bold', marginBottom: 8 },
  fare: { fontSize: 20, fontWeight: 'bold', color: '#198754', marginVertical: 12 },
  successTitle: { fontSize: 28, color: '#198754', textAlign: 'center', marginBottom: 16 },
  ticketCard: { backgroundColor: '#fff', padding: 16, borderRadius: 10, marginBottom: 12, borderWidth: 1, borderColor: '#ddd' },
  ticketBus: { fontSize: 18, fontWeight: 'bold' },
  ticketAmount: { fontSize: 16, color: '#198754' },
  ticketId: { fontSize: 14, color: '#555', marginTop: 4 },
  ticketDetail: { fontSize: 16, marginVertical: 4 },
  ticketFare: { fontSize: 20, fontWeight: 'bold', color: '#198754', marginVertical: 8 },
  ticketDate: { fontSize: 14, color: '#666' },
  statusText: { fontWeight: 'bold' },
  noTickets: { textAlign: 'center', marginTop: 100, color: '#666', fontSize: 18 },
  camera: { flex: 1 },
  cancelBtn: { backgroundColor: '#dc3545', padding: 16, borderRadius: 8, alignItems: 'center', margin: 20 },
  qrContainer: { alignItems: 'center', marginVertical: 20, backgroundColor: '#fff', padding: 10, borderRadius: 8, elevation: 4 },
  qrContainerSmall: { alignItems: 'center', marginTop: 12 },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  fareLabel: { flex: 1, fontSize: 16 },
  listItem: { padding: 12, backgroundColor: '#f0f0f0', borderRadius: 8, marginVertical: 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  listItemText: { fontSize: 16, flex: 1 },
  deleteText: { color: '#dc3545', fontSize: 14, fontWeight: 'bold' },
  busListItem: { padding: 12, backgroundColor: '#f9f9f9', borderRadius: 8, marginVertical: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  busListTitle: { fontSize: 16, fontWeight: 'bold' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scannerOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 40 },
  scannerFrame: { width: 260, height: 260, borderWidth: 2, borderColor: '#fff', borderRadius: 12, marginBottom: 80 },
});