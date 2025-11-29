import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, Alert, ActivityIndicator, FlatList, SafeAreaView, RefreshControl, Modal, KeyboardAvoidingView, Platform, Vibration, ScrollView } from 'react-native';
import axios from 'axios';

// ==========================================
// ⚠️ CẤU HÌNH ĐỊA CHỈ SERVER (ONLINE)
// ==========================================
const DOMAIN = 'https://qly74031.pythonanywhere.com'; 
const API_BASE_URL = `${DOMAIN}/api`;

// ==========================================
// 1. MÀN HÌNH ĐĂNG NHẬP
// ==========================================
const LoginScreen = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!username || !password) return Alert.alert("Lỗi", "Vui lòng nhập đầy đủ thông tin");
    setLoading(true);
    try {
      const response = await axios.post(`${API_BASE_URL}/login/`, { username, password });
      onLoginSuccess(response.data.token);
    } catch (error) {
      Alert.alert("Đăng nhập thất bại", "Kiểm tra lại tài khoản hoặc kết nối mạng.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.loginContainer}>
      <Text style={styles.logo}>HOTEL PMS</Text>
      <Text style={styles.subtitle}>Quản lý khách sạn chuyên nghiệp</Text>
      <View style={styles.inputGroup}>
        <TextInput 
            style={styles.input} 
            placeholder="Tên đăng nhập" 
            placeholderTextColor="#999"
            value={username} 
            onChangeText={setUsername} 
            autoCapitalize="none" 
        />
        <TextInput 
            style={styles.input} 
            placeholder="Mật khẩu" 
            placeholderTextColor="#999"
            value={password} 
            onChangeText={setPassword} 
            secureTextEntry 
        />
      </View>
      <TouchableOpacity style={styles.loginButton} onPress={handleLogin} disabled={loading}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.loginButtonText}>ĐĂNG NHẬP</Text>}
      </TouchableOpacity>
      <Text style={styles.ipText}>Server: {DOMAIN}</Text>
    </View>
  );
};

// ==========================================
// 2. MÀN HÌNH DASHBOARD
// ==========================================
const DashboardScreen = ({ token, onLogout }) => {
  const [rooms, setRooms] = useState([]);
  const [services, setServices] = useState([]);
  const [requests, setRequests] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  
  const [unreadCount, setUnreadCount] = useState(0);
  const lastRequestCount = useRef(0);

  const [selectedRoom, setSelectedRoom] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [serviceModalVisible, setServiceModalVisible] = useState(false);
  const [requestModalVisible, setRequestModalVisible] = useState(false);
  const [checkoutModalVisible, setCheckoutModalVisible] = useState(false);
  const [walkInModalVisible, setWalkInModalVisible] = useState(false);

  const [selectedService, setSelectedService] = useState(null);
  const [quantity, setQuantity] = useState('1');
  
  // Walk-in Data (Thêm địa chỉ)
  const [guestName, setGuestName] = useState('');
  const [guestID, setGuestID] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestDob, setGuestDob] = useState('');
  const [guestAddress, setGuestAddress] = useState(''); // <--- THÊM STATE ĐỊA CHỈ

  const [submitting, setSubmitting] = useState(false);
  const [billData, setBillData] = useState(null);
  const [processing, setProcessing] = useState(false);

  // --- API CALLS ---
  const fetchRooms = async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/dashboard/`, { headers: { Authorization: `Token ${token}` } });
      setRooms(res.data);
    } catch (error) { console.error(error); }
  };

  const fetchServices = async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/services/`, { headers: { Authorization: `Token ${token}` } });
      setServices(res.data);
    } catch (error) { console.error(error); }
  };

  const fetchRequests = async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/guest-requests/`, { headers: { Authorization: `Token ${token}` } });
      const activeRequests = res.data.filter(r => r.status !== 'Completed');
      setRequests(activeRequests);
      const newRequestsCount = activeRequests.filter(r => r.status === 'New').length;
      setUnreadCount(newRequestsCount);
      if (newRequestsCount > lastRequestCount.current) {
        Vibration.vibrate(500);
        Alert.alert("🛎️ CÓ YÊU CẦU MỚI!", `Bạn có ${newRequestsCount} yêu cầu chưa xử lý.`);
      }
      lastRequestCount.current = newRequestsCount;
    } catch (error) { console.error(error); }
  };

  useEffect(() => { 
    fetchRooms(); fetchServices(); fetchRequests();
    const intervalId = setInterval(fetchRequests, 10000);
    return () => clearInterval(intervalId); 
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchRooms(), fetchServices(), fetchRequests()]);
    setRefreshing(false);
  };

  const handleCheckin = async () => {
    setProcessing(true);
    try {
        await axios.post(`${API_BASE_URL}/reservation/${selectedRoom.reservation_id}/checkin/`, {}, { headers: { Authorization: `Token ${token}` } });
        Alert.alert("Thành công", `Đã Check-in phòng ${selectedRoom.room_number}.`);
        setModalVisible(false); fetchRooms();
    } catch (error) { Alert.alert("Lỗi", "Không thể Check-in."); } 
    finally { setProcessing(false); }
  };

  // --- ACTION: CHECK-IN KHÁCH VÃNG LAI (CẬP NHẬT) ---
  const handleWalkInSubmit = async () => {
      if (!guestName || !guestID) return Alert.alert("Thiếu thông tin", "Vui lòng nhập Tên và Số CMND/CCCD.");
      
      let dobToSend = null;
      if (guestDob) {
          const dateRegex = /^(\d{2})[/-](\d{2})[/-](\d{4})$/;
          if (!dateRegex.test(guestDob)) {
              return Alert.alert("Lỗi ngày sinh", "Vui lòng nhập đúng định dạng: dd/mm/yyyy hoặc dd-mm-yyyy");
          }
          const parts = guestDob.split(/[/-]/); 
          dobToSend = `${parts[2]}-${parts[1]}-${parts[0]}`;
      }

      setProcessing(true);
      try {
          await axios.post(`${API_BASE_URL}/room/${selectedRoom.room_id}/walk-in/`, {
              full_name: guestName,
              id_number: guestID,
              phone: guestPhone,
              dob: dobToSend,
              address: guestAddress // <--- GỬI ĐỊA CHỈ LÊN SERVER
          }, { headers: { Authorization: `Token ${token}` } });

          Alert.alert("Thành công", `Đã nhận khách cho phòng ${selectedRoom.room_number}.`);
          setWalkInModalVisible(false);
          setModalVisible(false);
          // Reset form
          setGuestName(''); setGuestID(''); setGuestPhone(''); setGuestDob(''); setGuestAddress('');
          fetchRooms();
      } catch (error) {
          console.error(error);
          Alert.alert("Lỗi", "Không thể tạo Check-in. CMND có thể đã tồn tại hoặc lỗi mạng.");
      } finally {
          setProcessing(false);
      }
  };

  const handleAddServiceSubmit = async () => {
    if (!selectedService || !quantity) return Alert.alert("Thiếu thông tin", "Chọn dịch vụ và số lượng.");
    setSubmitting(true);
    try {
        await axios.post(`${API_BASE_URL}/add-service/`, {
            reservation_id: selectedRoom.reservation_id,
            item_id: selectedService.id,
            quantity: parseInt(quantity)
        }, { headers: { Authorization: `Token ${token}` } });
        Alert.alert("Thành công", "Đã thêm dịch vụ.");
        setServiceModalVisible(false); setModalVisible(false); setQuantity('1'); setSelectedService(null);
    } catch (error) { Alert.alert("Lỗi", "Không thể thêm dịch vụ."); } 
    finally { setSubmitting(false); }
  };

  const handlePreviewCheckout = async () => {
    setProcessing(true);
    try {
        const res = await axios.get(`${API_BASE_URL}/reservation/${selectedRoom.reservation_id}/checkout/`, { headers: { Authorization: `Token ${token}` } });
        setBillData(res.data); setCheckoutModalVisible(true);
    } catch (error) { Alert.alert("Lỗi", "Không thể lấy hóa đơn."); } 
    finally { setProcessing(false); }
  };

  const handleConfirmCheckout = async () => {
    setProcessing(true);
    try {
        await axios.post(`${API_BASE_URL}/reservation/${selectedRoom.reservation_id}/checkout/`, {}, { headers: { Authorization: `Token ${token}` } });
        Alert.alert("Thành công", `Đã trả phòng ${selectedRoom.room_number}.`);
        setCheckoutModalVisible(false); setModalVisible(false); fetchRooms();
    } catch (error) { Alert.alert("Lỗi", "Không thể trả phòng."); } 
    finally { setProcessing(false); }
  };

  const handleCompleteRequest = async (reqId) => {
    try {
        await axios.patch(`${API_BASE_URL}/guest-requests/${reqId}/`, { status: 'Completed' }, { headers: { Authorization: `Token ${token}` } });
        Alert.alert("Đã xử lý", "Yêu cầu hoàn thành."); fetchRequests();
    } catch (error) { Alert.alert("Lỗi", "Không thể cập nhật."); }
  };

  const getStatusColor = (status) => {
    switch (status) { case 'Vacant': return '#28a745'; case 'Occupied': return '#dc3545'; case 'Booked': return '#ffc107'; default: return '#6c757d'; }
  };

  const renderRoomItem = ({ item }) => (
    <TouchableOpacity style={[styles.roomCard, { borderLeftColor: getStatusColor(item.status) }]} onPress={() => { setSelectedRoom(item); setModalVisible(true); }}>
      <View style={styles.roomHeader}>
        <Text style={styles.roomNumber}>P.{item.room_number}</Text>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) }]}><Text style={styles.statusText}>{item.status_display}</Text></View>
      </View>
      <Text style={styles.roomType}>{item.room_type} - {parseInt(item.price).toLocaleString()} đ</Text>
      {item.guest_name ? <Text style={styles.guestName}>👤 {item.guest_name}</Text> : <Text style={styles.emptyText}>--- Trống ---</Text>}
      {item.is_alerting && <Text style={styles.alertText}>⚠️ Sắp Check-in</Text>}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.dashboardContainer}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Sơ đồ phòng</Text>
        <View style={{flexDirection:'row', alignItems:'center'}}>
            <TouchableOpacity style={styles.bellBtn} onPress={() => setRequestModalVisible(true)}>
                <Text style={{fontSize: 24}}>🔔</Text>
                {unreadCount > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{unreadCount}</Text></View>}
            </TouchableOpacity>
            <TouchableOpacity onPress={onLogout}><Text style={styles.logoutText}>Thoát</Text></TouchableOpacity>
        </View>
      </View>
      <FlatList data={rooms} renderItem={renderRoomItem} keyExtractor={item => item.room_id.toString()} contentContainerStyle={styles.listContent} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />} numColumns={2} />

      <Modal animationType="slide" transparent={true} visible={modalVisible} onRequestClose={() => setModalVisible(false)}>
        <View style={styles.centeredView}>
          <View style={styles.modalView}>
            {selectedRoom && (
              <>
                <Text style={styles.modalTitle}>Phòng {selectedRoom.room_number}</Text>
                <Text style={[styles.statusLabel, {color: getStatusColor(selectedRoom.status)}]}>{selectedRoom.status_display}</Text>
                <View style={styles.infoBox}>
                    <Text>Loại: {selectedRoom.room_type}</Text>
                    {selectedRoom.guest_name && <Text style={{fontWeight:'bold', marginTop:5}}>Khách: {selectedRoom.guest_name}</Text>}
                </View>
                <View style={styles.modalActions}>
                    {selectedRoom.status === 'Occupied' ? (
                        <>
                            <TouchableOpacity style={[styles.fullBtn, {backgroundColor: '#28a745'}]} onPress={() => setServiceModalVisible(true)}><Text style={styles.btnText}>➕ Thêm Dịch vụ</Text></TouchableOpacity>
                            <TouchableOpacity style={[styles.fullBtn, {backgroundColor: '#dc3545'}]} onPress={handlePreviewCheckout} disabled={processing}><Text style={styles.btnText}>💸 Thanh toán & Trả phòng</Text></TouchableOpacity>
                        </>
                    ) : selectedRoom.status === 'Booked' ? (
                        <TouchableOpacity style={[styles.fullBtn, {backgroundColor: '#007bff'}]} onPress={handleCheckin} disabled={processing}><Text style={styles.btnText}>🛎️ CHECK-IN NHẬN PHÒNG</Text></TouchableOpacity>
                    ) : (
                        <TouchableOpacity style={[styles.fullBtn, {backgroundColor: '#007bff'}]} onPress={() => setWalkInModalVisible(true)}><Text style={styles.btnText}>👤 CHECK-IN KHÁCH</Text></TouchableOpacity>
                    )}
                </View>
                <TouchableOpacity style={styles.closeBtn} onPress={() => setModalVisible(false)}><Text>Đóng</Text></TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* MODAL 5: CHECK-IN KHÁCH LẺ (ĐÃ CẬP NHẬT GIAO DIỆN) */}
      <Modal animationType="fade" transparent={true} visible={walkInModalVisible} onRequestClose={() => setWalkInModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.centeredView}>
            <View style={styles.modalView}>
                <Text style={styles.modalTitle}>Nhận khách {selectedRoom?.room_number}</Text>
                <View style={{width: '100%', marginBottom: 15}}>
                    <TextInput 
                        style={styles.inputField} 
                        placeholder="Họ và Tên (Bắt buộc)" 
                        placeholderTextColor="#888"
                        value={guestName} 
                        onChangeText={setGuestName} 
                    />
                    <TextInput 
                        style={styles.inputField} 
                        placeholder="Số CMND/CCCD (Bắt buộc)" 
                        placeholderTextColor="#888"
                        value={guestID} 
                        onChangeText={setGuestID} 
                    />
                    <TextInput 
                        style={styles.inputField} 
                        placeholder="Ngày sinh (dd/mm/yyyy hoặc dd-mm-yyyy)" 
                        placeholderTextColor="#888"
                        value={guestDob} 
                        onChangeText={setGuestDob} 
                        keyboardType="numeric"
                    />
                    <TextInput 
                        style={styles.inputField} 
                        placeholder="Số điện thoại" 
                        placeholderTextColor="#888"
                        value={guestPhone} 
                        onChangeText={setGuestPhone} 
                        keyboardType="phone-pad" 
                    />
                    {/* 👇 THÊM Ô ĐỊA CHỈ */}
                    <TextInput 
                        style={[styles.inputField, {height: 60}]} 
                        placeholder="Địa chỉ (Quê quán, Thường trú...)" 
                        placeholderTextColor="#888"
                        value={guestAddress} 
                        onChangeText={setGuestAddress}
                        multiline={true}
                    />
                </View>
                <TouchableOpacity style={[styles.fullBtn, {backgroundColor: '#007bff'}]} onPress={handleWalkInSubmit} disabled={processing}>
                    {processing ? <ActivityIndicator color="#fff"/> : <Text style={styles.btnText}>XÁC NHẬN CHECK-IN</Text>}
                </TouchableOpacity>
                <TouchableOpacity style={styles.closeBtn} onPress={() => setWalkInModalVisible(false)}><Text>Hủy bỏ</Text></TouchableOpacity>
            </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal animationType="fade" transparent={true} visible={serviceModalVisible} onRequestClose={() => setServiceModalVisible(false)}>
        <KeyboardAvoidingView behavior="padding" style={styles.centeredView}><View style={[styles.modalView, {height:'70%'}]}><Text style={styles.modalTitle}>Chọn Dịch Vụ</Text><FlatList data={services} keyExtractor={item=>item.id.toString()} style={{width:'100%', marginBottom:15}} renderItem={({item})=><TouchableOpacity style={[styles.serviceItem, selectedService?.id===item.id && styles.serviceItemActive]} onPress={()=>setSelectedService(item)}><Text style={{fontWeight:'bold'}}>{item.item_name}</Text><Text>{parseInt(item.price).toLocaleString()} đ</Text></TouchableOpacity>}/><View style={styles.qtyContainer}><Text style={{fontWeight:'bold', marginRight:10}}>Số lượng:</Text><TextInput style={styles.qtyInput} keyboardType="numeric" value={quantity} onChangeText={setQuantity}/></View><TouchableOpacity style={[styles.fullBtn, {backgroundColor:'#007bff'}]} onPress={handleAddServiceSubmit} disabled={submitting}>{submitting?<ActivityIndicator color="#fff"/>:<Text style={styles.btnText}>XÁC NHẬN</Text>}</TouchableOpacity><TouchableOpacity style={styles.closeBtn} onPress={()=>setServiceModalVisible(false)}><Text>Hủy bỏ</Text></TouchableOpacity></View></KeyboardAvoidingView>
      </Modal>
      <Modal animationType="slide" visible={requestModalVisible} onRequestClose={() => setRequestModalVisible(false)}><SafeAreaView style={{flex:1, backgroundColor: '#f8f9fa'}}><View style={styles.header}><Text style={styles.headerTitle}>Danh sách Yêu cầu</Text><TouchableOpacity onPress={() => setRequestModalVisible(false)}><Text style={{color:'#007bff', fontSize: 16}}>Đóng</Text></TouchableOpacity></View><FlatList data={requests} keyExtractor={item => item.id.toString()} contentContainerStyle={{padding: 15}} renderItem={({item}) => (<View style={styles.requestCard}><View style={styles.reqHeader}><Text style={styles.reqRoom}>🚪 Phòng {item.room_number}</Text><Text style={styles.reqTime}>{new Date(item.created_at).toLocaleTimeString().slice(0,5)}</Text></View><Text style={styles.reqContent}>📝 {item.content}</Text><View style={styles.reqFooter}><Text style={[styles.reqStatus, {color: item.status === 'New' ? '#dc3545' : '#007bff'}]}>{item.status === 'New' ? 'Mới' : 'Đang xử lý'}</Text><TouchableOpacity style={styles.btnComplete} onPress={() => handleCompleteRequest(item.id)}><Text style={{color:'white', fontWeight:'bold'}}>✅ Xong</Text></TouchableOpacity></View></View>)} ListEmptyComponent={<View style={{alignItems:'center', marginTop: 50}}><Text style={{color:'#888'}}>Không có yêu cầu nào cần xử lý.</Text></View>} /></SafeAreaView></Modal>
      <Modal animationType="slide" transparent={true} visible={checkoutModalVisible} onRequestClose={() => setCheckoutModalVisible(false)}><View style={styles.centeredView}><View style={styles.modalView}><Text style={[styles.modalTitle, {color: '#dc3545'}]}>HÓA ĐƠN TẠM TÍNH</Text>{billData && (<View style={{width: '100%', marginVertical: 10}}><Text style={styles.billRow}>Phòng: <Text style={{fontWeight:'bold'}}>{billData.room_number}</Text></Text><Text style={styles.billRow}>Khách: <Text style={{fontWeight:'bold'}}>{billData.guest_name}</Text></Text><View style={styles.divider}/><Text style={styles.billRow}>Tiền phòng ({billData.num_nights} đêm):</Text><Text style={styles.billValue}>{parseInt(billData.total_room_cost).toLocaleString()} đ</Text><Text style={[styles.billRow, {marginTop:5}]}>Tiền dịch vụ:</Text><Text style={styles.billValue}>{parseInt(billData.total_service_cost).toLocaleString()} đ</Text><View style={styles.divider}/><Text style={[styles.billRow, {fontSize: 18, color: '#dc3545'}]}>TỔNG CỘNG:</Text><Text style={[styles.billValue, {fontSize: 22, fontWeight:'bold', color: '#dc3545'}]}>{parseInt(billData.final_bill).toLocaleString()} đ</Text></View>)}<TouchableOpacity style={[styles.fullBtn, {backgroundColor: '#dc3545', marginTop: 15}]} onPress={handleConfirmCheckout} disabled={processing}>{processing ? <ActivityIndicator color="#fff"/> : <Text style={styles.btnText}>XÁC NHẬN TRẢ PHÒNG</Text>}</TouchableOpacity><TouchableOpacity style={styles.closeBtn} onPress={() => setCheckoutModalVisible(false)}><Text>Quay lại</Text></TouchableOpacity></View></View></Modal>

    </SafeAreaView>
  );
};

export default function App() { const [userToken, setUserToken] = useState(null); return <View style={{ flex: 1 }}>{userToken ? <DashboardScreen token={userToken} onLogout={() => setUserToken(null)} /> : <LoginScreen onLoginSuccess={setUserToken} />}</View>; }

const styles = StyleSheet.create({
  loginContainer: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: '#f8f9fa' },
  logo: { fontSize: 32, fontWeight: 'bold', color: '#007bff', textAlign: 'center', marginBottom: 5 },
  subtitle: { fontSize: 16, color: '#6c757d', textAlign: 'center', marginBottom: 40 },
  inputGroup: { marginBottom: 20 },
  input: { backgroundColor: 'white', padding: 15, borderRadius: 8, marginBottom: 15, borderWidth: 1, borderColor: '#ced4da' },
  loginButton: { backgroundColor: '#007bff', padding: 15, borderRadius: 8, alignItems: 'center' },
  loginButtonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  ipText: { textAlign: 'center', marginTop: 30, color: '#adb5bd', fontSize: 12 },
  dashboardContainer: { flex: 1, backgroundColor: '#e9ecef' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, backgroundColor: 'white', elevation: 2, paddingTop: 40 },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#343a40' },
  logoutText: { color: '#dc3545', fontWeight: 'bold' },
  bellBtn: { marginRight: 15, position: 'relative' },
  badge: { position: 'absolute', right: -5, top: -5, backgroundColor: 'red', borderRadius: 10, width: 20, height: 20, justifyContent: 'center', alignItems: 'center' },
  badgeText: { color: 'white', fontSize: 10, fontWeight: 'bold' },
  listContent: { padding: 10 },
  roomCard: { flex: '47%', backgroundColor: 'white', margin: 5, padding: 15, borderRadius: 8, borderLeftWidth: 5, elevation: 2, minHeight: 120 },
  roomHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  roomNumber: { fontSize: 18, fontWeight: 'bold' },
  statusBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  statusText: { color: 'white', fontSize: 10, fontWeight: 'bold' },
  roomType: { fontSize: 12, color: '#6c757d', marginBottom: 10 },
  guestName: { fontSize: 14, fontWeight: '500', color: '#343a40' },
  emptyText: { fontSize: 12, color: '#adb5bd', fontStyle: 'italic' },
  alertText: { color: '#dc3545', fontWeight: 'bold', fontSize: 12, marginTop: 5 },
  requestCard: { backgroundColor: 'white', padding: 15, borderRadius: 8, marginBottom: 10, elevation: 2 },
  reqHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  reqRoom: { fontWeight: 'bold', fontSize: 16 },
  reqTime: { color: '#888', fontSize: 12 },
  reqContent: { fontSize: 16, marginVertical: 10, color: '#333' },
  reqFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reqStatus: { fontWeight: 'bold' },
  btnComplete: { backgroundColor: '#28a745', paddingHorizontal: 15, paddingVertical: 8, borderRadius: 5 },
  centeredView: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: 'rgba(0,0,0,0.5)' },
  modalView: { width: '90%', backgroundColor: "white", borderRadius: 15, padding: 20, alignItems: "center", elevation: 5, maxHeight: '80%' },
  modalTitle: { fontSize: 22, fontWeight: "bold", marginBottom: 5 },
  statusLabel: { fontWeight: 'bold', marginBottom: 15 },
  infoBox: { width: '100%', padding: 10, backgroundColor: '#f8f9fa', borderRadius: 8, marginBottom: 20 },
  modalActions: { width: '100%', marginBottom: 10 },
  fullBtn: { width: '100%', padding: 15, borderRadius: 8, marginBottom: 10, alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
  btnText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  closeBtn: { padding: 10, marginTop: 5 },
  serviceItem: { flexDirection: 'row', justifyContent: 'space-between', padding: 15, borderBottomWidth: 1, borderBottomColor: '#eee', width: '100%' },
  serviceItemActive: { backgroundColor: '#e7f1ff', borderColor: '#007bff', borderWidth: 1, borderRadius: 5 },
  qtyContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 20, width: '100%', justifyContent: 'center' },
  qtyInput: { borderWidth: 1, borderColor: '#ccc', borderRadius: 5, padding: 10, width: 60, textAlign: 'center', fontSize: 16 },
  billRow: { fontSize: 16, color: '#333', marginBottom: 5 },
  billValue: { fontSize: 18, fontWeight: 'bold', textAlign: 'right', marginBottom: 5 },
  divider: { height: 1, backgroundColor: '#ddd', marginVertical: 10 },
  
  // 👇 Đã cập nhật inputField để hiển thị rõ ràng
  inputField: { width: '100%', padding: 12, borderWidth: 1, borderColor: '#ccc', borderRadius: 8, marginBottom: 12, backgroundColor: '#f9f9f9', color: '#333' }
});