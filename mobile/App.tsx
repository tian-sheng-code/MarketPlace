import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { type ComponentProps, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  type StyleProp,
  StyleSheet,
  Text,
  TextInput,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';

type Tab = 'home' | 'cart' | 'seller' | 'chat' | 'me';
type SortMode = 'featured' | 'price-low' | 'price-high' | 'top-sold';
type IconName = ComponentProps<typeof Ionicons>['name'];

type Product = {
  id: number;
  name: string;
  category: string;
  description: string;
  sellerName: string;
  price: number;
  originalPrice?: number;
  stock: number;
  imageUrl: string;
  shippingLabel: string;
  rating: number;
  sold: number;
  isActive?: boolean;
};

type Voucher = {
  id: number;
  code: string;
  title: string;
  description: string;
  minimumSpend: number;
  discountAmount: number;
};

type CartLine = {
  product: Product;
  quantity: number;
};

type Order = {
  id: number;
  buyerName: string;
  phone: string;
  email: string;
  address: string;
  paymentMethod: string;
  shippingMethod: string;
  voucherCode?: string;
  discount: number;
  shippingFee: number;
  status: string;
  paymentStatus: string;
  trackingNumber: string;
  total: number;
  items: Array<{
    id: number;
    productId: number;
    productName: string;
    quantity: number;
    unitPrice: number;
  }>;
};

type ChatMessage = {
  id: number;
  sender: string;
  message: string;
  createdAt: string;
};

type ReturnRequest = {
  id: number;
  orderId: number;
  buyerName: string;
  reason: string;
  status: string;
  createdAt: string;
};

type SellerSummary = {
  productCount: number;
  activeListings: number;
  totalSold: number;
  revenue: number;
  pendingShipments: number;
  lowStock: number;
};

type UserProfile = {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  postalCode: string;
  avatarInitials: string;
};

type CartLineResponse = {
  product: Product;
  quantity: number;
};

const API_BASE = process.env.EXPO_PUBLIC_API_BASE ?? 'http://localhost:5095';
const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const USER_STORAGE_KEY = 'marketplace:userId';
const categories = ['All', 'Electronics', 'Fashion', 'Home', 'Beauty', 'Groceries', 'Sports'];
const tabMeta: Record<Tab, { label: string; icon: IconName; activeIcon: IconName }> = {
  home: { label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  cart: { label: 'Cart', icon: 'bag-handle-outline', activeIcon: 'bag-handle' },
  seller: { label: 'Seller', icon: 'storefront-outline', activeIcon: 'storefront' },
  chat: { label: 'Chat', icon: 'chatbubbles-outline', activeIcon: 'chatbubbles' },
  me: { label: 'Me', icon: 'person-circle-outline', activeIcon: 'person-circle' },
};

const fallbackProducts: Product[] = [
  {
    id: 1,
    name: 'Wireless Noise Cancelling Earbuds',
    category: 'Electronics',
    description: 'Low latency earbuds with active noise cancelling, clear calls, and fast charging.',
    sellerName: 'TechHub SG',
    price: 39.9,
    originalPrice: 79.9,
    stock: 85,
    imageUrl: 'https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?auto=format&fit=crop&w=900&q=80',
    shippingLabel: 'Free shipping',
    rating: 4.8,
    sold: 1240,
  },
  {
    id: 2,
    name: 'Korean Oversized Cotton Tee',
    category: 'Fashion',
    description: 'Soft heavyweight cotton tee with relaxed streetwear fit and easy daily styling.',
    sellerName: 'Everyday Fits',
    price: 14.5,
    originalPrice: 24.9,
    stock: 230,
    imageUrl: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=80',
    shippingLabel: 'Ships in 24h',
    rating: 4.7,
    sold: 980,
  },
];

function money(value: number) {
  return new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD' }).format(value);
}

function apiUrl(path: string) {
  if (path.startsWith('/uploads')) return `${API_BASE}${path}`;
  return path;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init);
  if (!response.ok) throw new Error(await response.text());
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

const appStorage = {
  async getItem(key: string) {
    if (Platform.OS === 'web' && typeof window !== 'undefined') return window.localStorage.getItem(key);
    return null;
  },
  async setItem(key: string, value: string) {
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.localStorage.setItem(key, value);
  },
  async removeItem(key: string) {
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.localStorage.removeItem(key);
  },
};

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState('');
  const [toast, setToast] = useState('Loading marketplace...');
  const [products, setProducts] = useState<Product[]>(fallbackProducts);
  const [sellerProducts, setSellerProducts] = useState<Product[]>(fallbackProducts);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [summary, setSummary] = useState<SellerSummary>({
    productCount: 0,
    activeListings: 0,
    totalSold: 0,
    revenue: 0,
    pendingShipments: 0,
    lowStock: 0,
  });
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('featured');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartHydrated, setCartHydrated] = useState(false);
  const [wishlist, setWishlist] = useState<number[]>([]);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [checkout, setCheckout] = useState({
    buyerName: 'Tian Sheng',
    phone: '+65 9000 0000',
    email: 'buyer@example.com',
    address: '1 Marketplace Avenue',
    postalCode: '018956',
    shippingMethod: 'Standard',
    paymentMethod: 'PayNow',
    voucherCode: '',
  });
  const [upload, setUpload] = useState({
    id: 0,
    name: '',
    category: 'Electronics',
    price: '19.90',
    originalPrice: '29.90',
    stock: '50',
    sellerName: 'My Shop',
    shippingLabel: 'Free shipping',
    description: '',
    imageUri: '',
    imageUrl: '',
  });
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authForm, setAuthForm] = useState({
    name: 'Tian Sheng',
    email: 'buyer@example.com',
    password: 'password123',
    phone: '+65 9000 0000',
    address: '1 Marketplace Avenue',
    postalCode: '018956',
  });
  const [chatText, setChatText] = useState('');
  const fly = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const [flyingImage, setFlyingImage] = useState('');

  useEffect(() => {
    void initializeApp();
  }, []);

  useEffect(() => {
    if (!user || !cartHydrated) return;
    const timeout = setTimeout(() => {
      void api(`/api/cart/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: cart.map((line) => ({ productId: line.product.id, quantity: line.quantity })) }),
      }).catch(() => setToast('Cart is offline. It will retry after API is available.'));
    }, 350);
    return () => clearTimeout(timeout);
  }, [cart, cartHydrated, user]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(progress, { toValue: 1, duration: 1150, easing: Easing.inOut(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }),
    );
    if (loading || refreshing || busy) {
      progress.setValue(0);
      loop.start();
    }
    return () => loop.stop();
  }, [busy, loading, progress, refreshing]);

  const filteredProducts = useMemo(() => {
    const filtered = products.filter((product) => {
      const text = `${product.name} ${product.description} ${product.sellerName}`.toLowerCase();
      const categoryMatch = selectedCategory === 'All' || product.category === selectedCategory;
      return categoryMatch && text.includes(query.toLowerCase());
    });

    return filtered.toSorted((a, b) => {
      if (sortMode === 'price-low') return a.price - b.price;
      if (sortMode === 'price-high') return b.price - a.price;
      if (sortMode === 'top-sold') return b.sold - a.sold;
      return b.rating - a.rating;
    });
  }, [products, query, selectedCategory, sortMode]);

  const subtotal = cart.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const bestVoucher = vouchers.find((voucher) => voucher.code === checkout.voucherCode && subtotal >= voucher.minimumSpend)
    ?? vouchers.find((voucher) => subtotal >= voucher.minimumSpend);
  const discount = bestVoucher?.discountAmount ?? 0;
  const shippingFee = checkout.shippingMethod === 'Express' ? 4.9 : checkout.shippingMethod === 'Pickup' ? 0 : 1.9;
  const total = Math.max(0, subtotal + shippingFee - discount);

  async function initializeApp() {
    setLoading(true);
    try {
      const storedUserId = Number(await appStorage.getItem(USER_STORAGE_KEY));
      const profile = await api<UserProfile>(`/api/profile/${storedUserId || 1}`);
      applyProfile(profile);
      await appStorage.setItem(USER_STORAGE_KEY, String(profile.id));
      await Promise.all([refreshData(), loadCart(profile.id)]);
    } catch {
      setToast('Using local fallback. Login/API unavailable.');
      await refreshData();
      setCartHydrated(true);
    } finally {
      setLoading(false);
    }
  }

  function applyProfile(profile: UserProfile) {
    setUser(profile);
    setCheckout((current) => ({
      ...current,
      buyerName: profile.name,
      phone: profile.phone,
      email: profile.email,
      address: profile.address,
      postalCode: profile.postalCode,
    }));
    setAuthForm((current) => ({
      ...current,
      name: profile.name,
      email: profile.email,
      phone: profile.phone,
      address: profile.address,
      postalCode: profile.postalCode,
    }));
  }

  async function loadCart(userId: number) {
    try {
      const lines = await api<CartLineResponse[]>(`/api/cart/${userId}`);
      setCart(lines.map((line) => ({ product: line.product, quantity: line.quantity })));
    } finally {
      setCartHydrated(true);
    }
  }

  async function refreshData() {
    setRefreshing(true);
    try {
      const [nextProducts, nextSellerProducts, nextVouchers, nextOrders, nextChat, nextReturns, nextSummary] = await Promise.all([
        api<Product[]>('/api/products'),
        api<Product[]>('/api/seller/products'),
        api<Voucher[]>('/api/vouchers'),
        api<Order[]>('/api/orders'),
        api<ChatMessage[]>('/api/chat'),
        api<ReturnRequest[]>('/api/returns'),
        api<SellerSummary>('/api/seller/summary'),
      ]);

      setProducts(nextProducts);
      setSellerProducts(nextSellerProducts);
      setVouchers(nextVouchers);
      setOrders(nextOrders);
      setChat(nextChat);
      setReturns(nextReturns);
      setSummary(nextSummary);
      setToast('Live SQL Server data loaded');
    } catch {
      setToast('Using local fallback. Start API or set API_BASE to your LAN IP.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  function switchTab(nextTab: Tab) {
    setSelectedProduct(null);
    setTab(nextTab);
  }

  function animateToCart(imageUrl: string) {
    setFlyingImage(apiUrl(imageUrl));
    fly.setValue(0);
    Animated.sequence([
      Animated.timing(fly, { toValue: 1, duration: 760, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.timing(fly, { toValue: 0, duration: 1, useNativeDriver: USE_NATIVE_DRIVER }),
    ]).start(() => setFlyingImage(''));
  }

  function addToCart(product: Product, quantity = 1, goCheckout = false) {
    animateToCart(product.imageUrl);
    setCart((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      if (existing) {
        return current.map((line) => line.product.id === product.id ? { ...line, quantity: line.quantity + quantity } : line);
      }
      return [...current, { product, quantity }];
    });
    setToast(`${product.name} added to cart`);
    if (goCheckout) {
      setSelectedProduct(null);
      setTab('cart');
    }
  }

  async function placeOrder() {
    if (!cart.length) return;
    if (!user) {
      setTab('me');
      setToast('Login before checkout');
      return;
    }
    setBusy('checkout');
    try {
      const order = await api<Order>('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...checkout,
          voucherCode: bestVoucher?.code ?? null,
          items: cart.map((line) => ({ productId: line.product.id, quantity: line.quantity })),
        }),
      });
      setCart([]);
      await api(`/api/cart/${user.id}`, { method: 'DELETE' });
      setOrders((current) => [order, ...current]);
      setToast(`Order #${order.id} placed`);
      await refreshData();
    } catch (error) {
      Alert.alert('Checkout failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy('');
    }
  }

  async function login() {
    setBusy('auth');
    try {
      const profile = await api<UserProfile>('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: authForm.email, password: authForm.password }),
      });
      applyProfile(profile);
      await appStorage.setItem(USER_STORAGE_KEY, String(profile.id));
      await loadCart(profile.id);
      setToast(`Welcome back, ${profile.name}`);
    } catch (error) {
      Alert.alert('Login failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy('');
    }
  }

  async function register() {
    setBusy('auth');
    try {
      const profile = await api<UserProfile>('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(authForm),
      });
      applyProfile(profile);
      await appStorage.setItem(USER_STORAGE_KEY, String(profile.id));
      setCart([]);
      setCartHydrated(true);
      setToast(`Account created for ${profile.name}`);
    } catch (error) {
      Alert.alert('Register failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy('');
    }
  }

  async function saveProfile(patch: Partial<UserProfile>) {
    if (!user) return;
    setBusy('profile');
    try {
      const profile = await api<UserProfile>(`/api/profile/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...user, ...patch }),
      });
      applyProfile(profile);
      setToast('Profile saved');
    } catch (error) {
      Alert.alert('Profile failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy('');
    }
  }

  async function logout() {
    setUser(null);
    setCart([]);
    setCartHydrated(false);
    await appStorage.removeItem(USER_STORAGE_KEY);
    setToast('Logged out');
    setTab('me');
  }

  async function pickImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow photo access to upload product images.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (!result.canceled) {
      setUpload((current) => ({ ...current, imageUri: result.assets[0].uri }));
    }
  }

  async function saveProduct() {
    if (!upload.name.trim()) {
      Alert.alert('Missing product name', 'Enter a product name before publishing.');
      return;
    }
    setBusy('product');
    try {
      let imageUrl = upload.imageUrl;
      if (upload.imageUri) {
        const form = new FormData();
        form.append('image', {
          uri: upload.imageUri,
          name: `product-${Date.now()}.jpg`,
          type: 'image/jpeg',
        } as unknown as Blob);
        const uploaded = await api<{ imageUrl: string }>('/api/uploads/product-image', { method: 'POST', body: form });
        imageUrl = uploaded.imageUrl;
      }

      const payload = {
        name: upload.name,
        category: upload.category,
        description: upload.description,
        sellerName: upload.sellerName,
        price: Number(upload.price),
        originalPrice: Number(upload.originalPrice),
        stock: Number(upload.stock),
        imageUrl,
        shippingLabel: upload.shippingLabel,
      };
      const product = await api<Product>(upload.id ? `/api/products/${upload.id}` : '/api/products', {
        method: upload.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      setSellerProducts((current) => upload.id ? current.map((item) => item.id === product.id ? product : item) : [product, ...current]);
      setUpload({
        id: 0,
        name: '',
        category: 'Electronics',
        price: '19.90',
        originalPrice: '29.90',
        stock: '50',
        sellerName: 'My Shop',
        shippingLabel: 'Free shipping',
        description: '',
        imageUri: '',
        imageUrl: '',
      });
      setToast(upload.id ? 'Listing updated' : 'Listing published');
      await refreshData();
    } catch (error) {
      Alert.alert('Save failed', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy('');
    }
  }

  async function patchProduct(product: Product, action: 'restock' | 'hide' | 'show') {
    setBusy(`${action}-${product.id}`);
    try {
      if (action === 'restock') {
        await api(`/api/products/${product.id}/stock`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stock: product.stock + 10 }),
        });
      } else {
        await api(`/api/products/${product.id}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: action === 'show' }),
        });
      }
      await refreshData();
      setToast(action === 'restock' ? 'Stock updated' : 'Listing updated');
    } finally {
      setBusy('');
    }
  }

  async function updateOrder(order: Order, status: string) {
    setBusy(`order-${order.id}`);
    try {
      await api(`/api/orders/${order.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      await refreshData();
      setToast(`Order #${order.id} marked ${status}`);
    } finally {
      setBusy('');
    }
  }

  async function sendChat() {
    if (!chatText.trim()) return;
    const message = chatText.trim();
    setChatText('');
    setChat((current) => [...current, { id: Date.now(), sender: 'Customer', message, createdAt: new Date().toISOString() }]);
    try {
      await api('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: 'Customer', message }),
      });
    } catch {
      setToast('Message kept locally. API unavailable.');
    }
  }

  function editProduct(product: Product) {
    setUpload({
      id: product.id,
      name: product.name,
      category: product.category,
      price: String(product.price),
      originalPrice: String(product.originalPrice ?? product.price),
      stock: String(product.stock),
      sellerName: product.sellerName,
      shippingLabel: product.shippingLabel,
      description: product.description,
      imageUri: '',
      imageUrl: product.imageUrl,
    });
    setToast('Listing loaded for editing');
  }

  const flyStyle = {
    opacity: fly.interpolate({ inputRange: [0, 0.08, 0.82, 1], outputRange: [0, 1, 1, 0] }),
    transform: [
      { translateX: fly.interpolate({ inputRange: [0, 1], outputRange: [0, 118] }) },
      { translateY: fly.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, -170, -620] }) },
      { scale: fly.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.7, 1.12, 0.2] }) },
      { rotate: fly.interpolate({ inputRange: [0, 1], outputRange: ['-8deg', '18deg'] }) },
    ],
  };
  const progressStyle = {
    transform: [
      { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-180, 420] }) },
      { scaleX: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.7, 1.3, 0.7] }) },
    ],
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.app}>
        <View style={styles.topbar}>
          <View>
            <Text style={styles.brand}>MarketPlace</Text>
            <Text style={styles.subtle}>{toast}</Text>
          </View>
          <Pressable style={({ pressed }) => [styles.cartButton, pressed && styles.pressed]} onPress={() => switchTab('cart')}>
            <Ionicons name="bag-handle" size={21} color="#ee4d2d" />
            {cart.length > 0 && <Text style={styles.cartBadge}>{cart.length}</Text>}
          </Pressable>
        </View>

        {(loading || refreshing || Boolean(busy)) && <View style={styles.progress}><Animated.View style={[styles.progressBar, progressStyle]} /></View>}
        {flyingImage ? <Animated.Image source={{ uri: flyingImage }} style={[styles.flyImage, flyStyle]} /> : null}

        {selectedProduct ? (
          <ProductDetail
            product={selectedProduct}
            wishlisted={wishlist.includes(selectedProduct.id)}
            onBack={() => setSelectedProduct(null)}
            onWishlist={() => setWishlist((current) => current.includes(selectedProduct.id) ? current.filter((id) => id !== selectedProduct.id) : [...current, selectedProduct.id])}
            onChat={() => switchTab('chat')}
            onFollow={() => setToast(`${selectedProduct.sellerName} followed`)}
            onShop={() => {
              setQuery(selectedProduct.sellerName);
              setSelectedProduct(null);
              switchTab('home');
            }}
            onAdd={(quantity) => addToCart(selectedProduct, quantity)}
            onBuy={(quantity) => addToCart(selectedProduct, quantity, true)}
          />
        ) : (
          <ScrollView
            style={styles.content}
            contentContainerStyle={styles.contentInner}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshData} tintColor="#ee4d2d" />}
          >
            {tab === 'home' && (
              <HomeScreen
                loading={loading}
                products={filteredProducts}
                vouchers={vouchers}
                query={query}
                selectedCategory={selectedCategory}
                sortMode={sortMode}
                showFilters={showFilters}
                onQuery={setQuery}
                onSort={setSortMode}
                onToggleFilters={() => setShowFilters((current) => !current)}
                onCategory={setSelectedCategory}
                onVoucher={(voucher) => {
                  setCheckout((current) => ({ ...current, voucherCode: voucher.code }));
                  switchTab('cart');
                }}
                onNavigate={switchTab}
                onOpen={setSelectedProduct}
                onAdd={addToCart}
              />
            )}
            {tab === 'cart' && (
              <CartScreen
                cart={cart}
                vouchers={vouchers}
                checkout={checkout}
                subtotal={subtotal}
                shippingFee={shippingFee}
                discount={discount}
                total={total}
                busy={busy === 'checkout'}
                onCheckoutChange={(patch) => setCheckout((current) => ({ ...current, ...patch }))}
                onQuantity={(productId, quantity) => setCart((current) => current.map((line) => line.product.id === productId ? { ...line, quantity } : line).filter((line) => line.quantity > 0))}
                onPlaceOrder={placeOrder}
              />
            )}
            {tab === 'seller' && (
              <SellerScreen
                loading={loading}
                summary={summary}
                upload={upload}
                sellerProducts={sellerProducts}
                orders={orders}
                returns={returns}
                busy={busy}
                onUploadChange={(patch) => setUpload((current) => ({ ...current, ...patch }))}
                onPickImage={pickImage}
                onSave={saveProduct}
                onEdit={editProduct}
                onPatchProduct={patchProduct}
                onOrderStatus={updateOrder}
              />
            )}
            {tab === 'chat' && <ChatScreen loading={loading} chat={chat} chatText={chatText} setChatText={setChatText} onSend={sendChat} />}
            {tab === 'me' && (
              <ProfileScreen
                user={user}
                authMode={authMode}
                authForm={authForm}
                busy={busy}
                orders={orders}
                returns={returns}
                vouchers={vouchers}
                wishlistCount={wishlist.length}
                onAuthMode={setAuthMode}
                onAuthForm={(patch) => setAuthForm((current) => ({ ...current, ...patch }))}
                onLogin={login}
                onRegister={register}
                onProfileSave={saveProfile}
                onLogout={logout}
                onOrderStatus={updateOrder}
              />
            )}
          </ScrollView>
        )}

        <View style={styles.tabbar}>
          {(['home', 'cart', 'seller', 'chat', 'me'] as Tab[]).map((item) => (
            <Pressable key={item} style={({ pressed }) => [styles.tabButton, pressed && styles.pressed]} onPress={() => switchTab(item)}>
              <Ionicons name={tab === item ? tabMeta[item].activeIcon : tabMeta[item].icon} size={22} color={tab === item ? '#ee4d2d' : '#64748b'} />
              <Text style={[styles.tabLabel, tab === item && styles.tabLabelActive]}>{tabMeta[item].label}</Text>
            </Pressable>
          ))}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function HomeScreen({
  loading,
  products,
  vouchers,
  query,
  selectedCategory,
  sortMode,
  showFilters,
  onQuery,
  onSort,
  onToggleFilters,
  onCategory,
  onVoucher,
  onNavigate,
  onOpen,
  onAdd,
}: {
  loading: boolean;
  products: Product[];
  vouchers: Voucher[];
  query: string;
  selectedCategory: string;
  sortMode: SortMode;
  showFilters: boolean;
  onQuery: (value: string) => void;
  onSort: (value: SortMode) => void;
  onToggleFilters: () => void;
  onCategory: (value: string) => void;
  onVoucher: (voucher: Voucher) => void;
  onNavigate: (tab: Tab) => void;
  onOpen: (product: Product) => void;
  onAdd: (product: Product) => void;
}) {
  return (
    <View>
      <View style={styles.searchRow}>
        <TextInput value={query} onChangeText={onQuery} placeholder="Search products, shops, deals" style={styles.searchInput} />
        <Pressable style={styles.smallButton} onPress={onToggleFilters}>
          <IconLabel name="options-outline" label="Filter" color="#334155" textStyle={styles.smallButtonText} />
        </Pressable>
      </View>
      {showFilters && (
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>Sort</Text>
          <View style={styles.segmentRow}>
            {(['featured', 'price-low', 'price-high', 'top-sold'] as SortMode[]).map((mode) => (
              <Pressable key={mode} style={[styles.segment, sortMode === mode && styles.segmentActive]} onPress={() => onSort(mode)}>
                <Text style={[styles.segmentText, sortMode === mode && styles.segmentTextActive]}>{mode.replace('-', ' ')}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      <View style={styles.hero}>
        <Text style={styles.heroEyebrow}>Mega Sale</Text>
        <Text style={styles.heroTitle}>Flash deals, vouchers, fast delivery</Text>
      </View>
      <View style={styles.quickGrid}>
        <Pressable style={({ pressed }) => [styles.quick, pressed && styles.pressed]} onPress={() => onCategory('All')}>
          <Ionicons name="rocket-outline" size={24} color="#ee4d2d" />
          <Text style={styles.quickText}>Free Ship</Text>
        </Pressable>
        <Pressable style={({ pressed }) => [styles.quick, pressed && styles.pressed]} onPress={() => vouchers[0] && onVoucher(vouchers[0])}>
          <Ionicons name="ticket-outline" size={24} color="#0f766e" />
          <Text style={styles.quickText}>Vouchers</Text>
        </Pressable>
        <Pressable style={({ pressed }) => [styles.quick, pressed && styles.pressed]} onPress={() => onNavigate('me')}>
          <Ionicons name="receipt-outline" size={24} color="#7c3aed" />
          <Text style={styles.quickText}>Orders</Text>
        </Pressable>
        <Pressable style={({ pressed }) => [styles.quick, pressed && styles.pressed]} onPress={() => onCategory('Electronics')}>
          <Ionicons name="storefront-outline" size={24} color="#2563eb" />
          <Text style={styles.quickText}>Mall</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.hScroll}>
        {loading ? <SkeletonVoucher /> : vouchers.map((voucher) => (
          <Pressable key={voucher.id} style={styles.voucher} onPress={() => onVoucher(voucher)}>
            <Text style={styles.voucherTitle}>{voucher.title}</Text>
            <Text style={styles.subtle}>{voucher.description}</Text>
            <Text style={styles.voucherCode}>{voucher.code}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.hScroll}>
        {categories.map((category) => (
          <Pressable key={category} style={[styles.chip, selectedCategory === category && styles.chipActive]} onPress={() => onCategory(category)}>
            <Text style={[styles.chipText, selectedCategory === category && styles.chipTextActive]}>{category}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <SectionTitle title="Daily Discover" detail={loading ? 'Loading...' : `${products.length} items`} />
      <View style={styles.productGrid}>
        {loading ? [0, 1, 2, 3].map((item) => <SkeletonProduct key={item} />) : products.map((product) => (
          <ProductCard key={product.id} product={product} onOpen={() => onOpen(product)} onAdd={() => onAdd(product)} />
        ))}
      </View>
    </View>
  );
}

function ProductCard({ product, onOpen, onAdd }: { product: Product; onOpen: () => void; onAdd: () => void }) {
  return (
    <Pressable style={({ pressed }) => [styles.productCard, pressed && styles.pressed]} onPress={onOpen}>
      <Image source={{ uri: apiUrl(product.imageUrl) }} style={styles.productImage} />
      <Text style={styles.shippingPill}>{product.shippingLabel}</Text>
      <View style={styles.productBody}>
        <Text numberOfLines={2} style={styles.productName}>{product.name}</Text>
        <Text style={styles.subtle}>{product.sellerName}</Text>
        <Text style={styles.rating}>{product.rating} rating | {product.sold} sold</Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{money(product.price)}</Text>
          <Pressable style={styles.addButton} onPress={(event) => { event.stopPropagation(); onAdd(); }}>
            <Ionicons name="add" size={23} color="#ee4d2d" />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

function ProductDetail({
  product,
  wishlisted,
  onBack,
  onWishlist,
  onChat,
  onFollow,
  onShop,
  onAdd,
  onBuy,
}: {
  product: Product;
  wishlisted: boolean;
  onBack: () => void;
  onWishlist: () => void;
  onChat: () => void;
  onFollow: () => void;
  onShop: () => void;
  onAdd: (quantity: number) => void;
  onBuy: (quantity: number) => void;
}) {
  const [quantity, setQuantity] = useState(1);
  return (
    <ScrollView style={styles.content} contentContainerStyle={styles.contentInner}>
      <Image source={{ uri: apiUrl(product.imageUrl) }} style={styles.detailImage} />
      <View style={styles.detailActions}>
        <Pressable style={styles.smallButton} onPress={onBack}>
          <IconLabel name="chevron-back" label="Back" color="#334155" textStyle={styles.smallButtonText} />
        </Pressable>
        <Pressable style={styles.smallButton} onPress={onWishlist}>
          <IconLabel name={wishlisted ? 'heart' : 'heart-outline'} label={wishlisted ? 'Saved' : 'Save'} color="#ee4d2d" textStyle={styles.smallButtonText} />
        </Pressable>
      </View>
      <View style={styles.panel}>
        <Text style={styles.detailPrice}>{money(product.price)}</Text>
        <Text style={styles.detailName}>{product.name}</Text>
        <Text style={styles.rating}>{product.rating} rating | {product.sold} sold | {product.stock} stock</Text>
        <Text style={styles.description}>{product.description}</Text>
      </View>
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>{product.sellerName}</Text>
        <Text style={styles.subtle}>Chat, follow shop, and view all products.</Text>
        <View style={styles.segmentRow}>
          <Pressable style={styles.segment} onPress={onChat}><IconLabel name="chatbubbles-outline" label="Chat" color="#475569" textStyle={styles.segmentText} /></Pressable>
          <Pressable style={styles.segment} onPress={onFollow}><IconLabel name="add-circle-outline" label="Follow" color="#475569" textStyle={styles.segmentText} /></Pressable>
          <Pressable style={styles.segment} onPress={onShop}><IconLabel name="storefront-outline" label="Shop" color="#475569" textStyle={styles.segmentText} /></Pressable>
        </View>
      </View>
      <View style={styles.quantityRow}>
        <Text style={styles.panelTitle}>Quantity</Text>
        <View style={styles.stepper}>
          <Pressable style={styles.stepperButton} onPress={() => setQuantity(Math.max(1, quantity - 1))}><Ionicons name="remove" size={18} color="#334155" /></Pressable>
          <Text style={styles.quantityText}>{quantity}</Text>
          <Pressable style={styles.stepperButton} onPress={() => setQuantity(Math.min(product.stock, quantity + 1))}><Ionicons name="add" size={18} color="#334155" /></Pressable>
        </View>
      </View>
      <View style={styles.stickyActions}>
        <Pressable style={styles.secondaryAction} onPress={() => onAdd(quantity)}>
          <IconLabel name="bag-add-outline" label="Add to Cart" color="#ee4d2d" textStyle={styles.secondaryActionText} />
        </Pressable>
        <Pressable style={styles.primaryAction} onPress={() => onBuy(quantity)}>
          <IconLabel name="flash-outline" label="Buy Now" color="#fff" textStyle={styles.primaryActionText} />
        </Pressable>
      </View>
    </ScrollView>
  );
}

function CartScreen({
  cart,
  vouchers,
  checkout,
  subtotal,
  shippingFee,
  discount,
  total,
  busy,
  onCheckoutChange,
  onQuantity,
  onPlaceOrder,
}: {
  cart: CartLine[];
  vouchers: Voucher[];
  checkout: Record<string, string>;
  subtotal: number;
  shippingFee: number;
  discount: number;
  total: number;
  busy: boolean;
  onCheckoutChange: (patch: Record<string, string>) => void;
  onQuantity: (productId: number, quantity: number) => void;
  onPlaceOrder: () => void;
}) {
  return (
    <View>
      <SectionTitle title="Cart" detail={`${cart.length} shops`} />
      {cart.length === 0 ? <EmptyState title="Your cart is empty" /> : cart.map((line) => (
        <View key={line.product.id} style={styles.cartItem}>
          <Image source={{ uri: apiUrl(line.product.imageUrl) }} style={styles.cartImage} />
          <View style={styles.flex}>
            <Text style={styles.productName}>{line.product.name}</Text>
            <Text style={styles.price}>{money(line.product.price)}</Text>
          </View>
          <View style={styles.stepper}>
            <Pressable style={styles.stepperButton} onPress={() => onQuantity(line.product.id, line.quantity - 1)}><Ionicons name="remove" size={18} color="#334155" /></Pressable>
            <Text style={styles.quantityText}>{line.quantity}</Text>
            <Pressable style={styles.stepperButton} onPress={() => onQuantity(line.product.id, line.quantity + 1)}><Ionicons name="add" size={18} color="#334155" /></Pressable>
          </View>
        </View>
      ))}
      <FormPanel title="Delivery">
        <Input label="Name" value={checkout.buyerName} onChangeText={(buyerName) => onCheckoutChange({ buyerName })} />
        <Input label="Phone" value={checkout.phone} onChangeText={(phone) => onCheckoutChange({ phone })} />
        <Input label="Address" value={checkout.address} onChangeText={(address) => onCheckoutChange({ address })} />
      </FormPanel>
      <FormPanel title="Payment">
        <View style={styles.segmentRow}>
          {['PayNow', 'Card', 'Cash on Delivery'].map((method) => (
            <Pressable key={method} style={[styles.segment, checkout.paymentMethod === method && styles.segmentActive]} onPress={() => onCheckoutChange({ paymentMethod: method })}>
              <Text style={[styles.segmentText, checkout.paymentMethod === method && styles.segmentTextActive]}>{method}</Text>
            </Pressable>
          ))}
        </View>
      </FormPanel>
      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Voucher</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {vouchers.map((voucher) => (
            <Pressable key={voucher.id} style={[styles.chip, checkout.voucherCode === voucher.code && styles.chipActive]} onPress={() => onCheckoutChange({ voucherCode: voucher.code })}>
              <Text style={[styles.chipText, checkout.voucherCode === voucher.code && styles.chipTextActive]}>{voucher.code}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Summary label="Subtotal" value={money(subtotal)} />
        <Summary label="Shipping" value={money(shippingFee)} />
        <Summary label="Discount" value={`-${money(discount)}`} />
        <Summary label="Total" value={money(total)} strong />
        <Pressable disabled={!cart.length || busy} style={[styles.primaryAction, (!cart.length || Boolean(busy)) && styles.disabled]} onPress={onPlaceOrder}>
          {busy ? <ActivityIndicator color="#fff" /> : <IconLabel name="card-outline" label="Checkout" color="#fff" textStyle={styles.primaryActionText} />}
        </Pressable>
      </View>
    </View>
  );
}

function SellerScreen({
  loading,
  summary,
  upload,
  sellerProducts,
  orders,
  returns,
  busy,
  onUploadChange,
  onPickImage,
  onSave,
  onEdit,
  onPatchProduct,
  onOrderStatus,
}: {
  loading: boolean;
  summary: SellerSummary;
  upload: Record<string, string | number>;
  sellerProducts: Product[];
  orders: Order[];
  returns: ReturnRequest[];
  busy: string;
  onUploadChange: (patch: Record<string, string | number>) => void;
  onPickImage: () => void;
  onSave: () => void;
  onEdit: (product: Product) => void;
  onPatchProduct: (product: Product, action: 'restock' | 'hide' | 'show') => void;
  onOrderStatus: (order: Order, status: string) => void;
}) {
  const pendingOrders = orders.filter((order) => order.status === 'Paid' || order.status === 'To Ship');
  return (
    <View>
      <SectionTitle title="Seller Centre" detail={`${summary.activeListings} active`} />
      <View style={styles.metricGrid}>
        {loading ? [0, 1, 2, 3].map((item) => <SkeletonMetric key={item} />) : (
          <>
            <Metric label="Revenue" value={money(summary.revenue)} />
            <Metric label="Sold" value={String(summary.totalSold)} />
            <Metric label="To Ship" value={String(summary.pendingShipments)} />
            <Metric label="Low Stock" value={String(summary.lowStock)} />
          </>
        )}
      </View>
      <FormPanel title={upload.id ? 'Edit Product' : 'Upload Product'}>
        <Pressable style={styles.imagePicker} onPress={onPickImage}>
          {upload.imageUri || upload.imageUrl ? <Image source={{ uri: apiUrl(String(upload.imageUri || upload.imageUrl)) }} style={styles.uploadPreview} /> : (
            <View style={styles.imagePickerEmpty}>
              <Ionicons name="image-outline" size={34} color="#ee4d2d" />
              <Text style={styles.imagePickerText}>Choose product image</Text>
            </View>
          )}
        </Pressable>
        <Input label="Product name" value={String(upload.name)} onChangeText={(name) => onUploadChange({ name })} />
        <Input label="Price" value={String(upload.price)} onChangeText={(price) => onUploadChange({ price })} />
        <Input label="Stock" value={String(upload.stock)} onChangeText={(stock) => onUploadChange({ stock })} />
        <Input label="Description" value={String(upload.description)} onChangeText={(description) => onUploadChange({ description })} multiline />
        <Pressable style={styles.primaryAction} onPress={onSave}>
          {busy === 'product' ? <ActivityIndicator color="#fff" /> : <IconLabel name={upload.id ? 'save-outline' : 'cloud-upload-outline'} label={upload.id ? 'Update Listing' : 'Publish Listing'} color="#fff" textStyle={styles.primaryActionText} />}
        </Pressable>
      </FormPanel>
      <SectionTitle title="Listings" detail={`${sellerProducts.length} products`} />
      {sellerProducts.map((product) => (
        <View key={product.id} style={styles.sellerRow}>
          <Image source={{ uri: apiUrl(product.imageUrl) }} style={styles.sellerImage} />
          <View style={styles.flex}>
            <Text style={styles.productName}>{product.name}</Text>
            <Text style={styles.subtle}>{product.stock} stock | {product.isActive === false ? 'Hidden' : 'Active'}</Text>
          </View>
          <View style={styles.sellerActions}>
            <Pressable style={styles.actionPill} onPress={() => onEdit(product)}>
              <IconLabel name="create-outline" label="Edit" color="#334155" textStyle={styles.actionPillText} />
            </Pressable>
            <Pressable style={styles.actionPill} onPress={() => onPatchProduct(product, 'restock')}>
              {busy === `restock-${product.id}` ? <ActivityIndicator size="small" color="#ee4d2d" /> : <IconLabel name="cube-outline" label="Stock" color="#334155" textStyle={styles.actionPillText} />}
            </Pressable>
            <Pressable style={styles.actionPill} onPress={() => onPatchProduct(product, product.isActive === false ? 'show' : 'hide')}>
              {busy === `hide-${product.id}` || busy === `show-${product.id}` ? <ActivityIndicator size="small" color="#ee4d2d" /> : <IconLabel name={product.isActive === false ? 'eye-outline' : 'eye-off-outline'} label={product.isActive === false ? 'Show' : 'Hide'} color="#334155" textStyle={styles.actionPillText} />}
            </Pressable>
          </View>
        </View>
      ))}
      <SectionTitle title="Fulfillment" detail={`${pendingOrders.length} pending`} />
      {pendingOrders.length === 0 ? <EmptyState title="No shipments waiting" /> : pendingOrders.map((order) => (
        <View key={order.id} style={styles.orderCard}>
          <Text style={styles.panelTitle}>Order #{order.id}</Text>
          <Text style={styles.subtle}>{order.items.map((item) => `${item.quantity}x ${item.productName}`).join(', ')}</Text>
          <Pressable style={styles.secondaryAction} onPress={() => onOrderStatus(order, 'Shipped')}>
            <IconLabel name="paper-plane-outline" label="Mark Shipped" color="#ee4d2d" textStyle={styles.secondaryActionText} />
          </Pressable>
        </View>
      ))}
      <SectionTitle title="Returns" detail={`${returns.length} total`} />
      {returns.length === 0 ? <EmptyState title="No return requests" /> : returns.map((item) => (
        <View key={item.id} style={styles.orderCard}>
          <Text style={styles.panelTitle}>Return #{item.id}</Text>
          <Text style={styles.subtle}>{item.reason}</Text>
          <Text style={styles.rating}>{item.status}</Text>
        </View>
      ))}
    </View>
  );
}

function ChatScreen({ loading, chat, chatText, setChatText, onSend }: { loading: boolean; chat: ChatMessage[]; chatText: string; setChatText: (value: string) => void; onSend: () => void }) {
  return (
    <View style={styles.chatScreen}>
      <SectionTitle title="Shop Chat" detail="Buyer seller support" />
      {loading ? [0, 1, 2].map((item) => <SkeletonChat key={item} mine={item % 2 === 1} />) : chat.map((message) => (
        <View key={message.id} style={[styles.chatBubble, message.sender === 'Customer' && styles.chatMine]}>
          <Text style={styles.chatSender}>{message.sender}</Text>
          <Text style={message.sender === 'Customer' ? styles.chatMineText : styles.chatText}>{message.message}</Text>
        </View>
      ))}
      <View style={styles.chatComposer}>
        <TextInput value={chatText} onChangeText={setChatText} placeholder="Ask about product, shipping, voucher" style={styles.chatInput} />
        <Pressable style={styles.sendButton} onPress={onSend}><Ionicons name="send" size={20} color="#fff" /></Pressable>
      </View>
    </View>
  );
}

function ProfileScreen({
  user,
  authMode,
  authForm,
  busy,
  orders,
  returns,
  vouchers,
  wishlistCount,
  onAuthMode,
  onAuthForm,
  onLogin,
  onRegister,
  onProfileSave,
  onLogout,
  onOrderStatus,
}: {
  user: UserProfile | null;
  authMode: 'login' | 'register';
  authForm: Record<string, string>;
  busy: string;
  orders: Order[];
  returns: ReturnRequest[];
  vouchers: Voucher[];
  wishlistCount: number;
  onAuthMode: (mode: 'login' | 'register') => void;
  onAuthForm: (patch: Record<string, string>) => void;
  onLogin: () => void;
  onRegister: () => void;
  onProfileSave: (patch: Partial<UserProfile>) => void;
  onLogout: () => void;
  onOrderStatus: (order: Order, status: string) => void;
}) {
  if (!user) {
    return (
      <View>
        <SectionTitle title={authMode === 'login' ? 'Login' : 'Create Account'} detail="Required for cart and checkout" />
        <View style={styles.panel}>
          <View style={styles.segmentRow}>
            <Pressable style={[styles.segment, authMode === 'login' && styles.segmentActive]} onPress={() => onAuthMode('login')}>
              <IconLabel name="log-in-outline" label="Login" color={authMode === 'login' ? '#ee4d2d' : '#475569'} textStyle={[styles.segmentText, authMode === 'login' && styles.segmentTextActive]} />
            </Pressable>
            <Pressable style={[styles.segment, authMode === 'register' && styles.segmentActive]} onPress={() => onAuthMode('register')}>
              <IconLabel name="person-add-outline" label="Register" color={authMode === 'register' ? '#ee4d2d' : '#475569'} textStyle={[styles.segmentText, authMode === 'register' && styles.segmentTextActive]} />
            </Pressable>
          </View>
          {authMode === 'register' && <Input label="Name" value={authForm.name} onChangeText={(name) => onAuthForm({ name })} />}
          <Input label="Email" value={authForm.email} onChangeText={(email) => onAuthForm({ email })} />
          <Input label="Password" value={authForm.password} onChangeText={(password) => onAuthForm({ password })} />
          {authMode === 'register' && (
            <>
              <Input label="Phone" value={authForm.phone} onChangeText={(phone) => onAuthForm({ phone })} />
              <Input label="Address" value={authForm.address} onChangeText={(address) => onAuthForm({ address })} />
              <Input label="Postal code" value={authForm.postalCode} onChangeText={(postalCode) => onAuthForm({ postalCode })} />
            </>
          )}
          <Pressable style={styles.primaryAction} onPress={authMode === 'login' ? onLogin : onRegister}>
            {busy === 'auth' ? <ActivityIndicator color="#fff" /> : <IconLabel name={authMode === 'login' ? 'log-in-outline' : 'person-add-outline'} label={authMode === 'login' ? 'Login' : 'Create Account'} color="#fff" textStyle={styles.primaryActionText} />}
          </Pressable>
          <Text style={styles.subtle}>Test account: buyer@example.com / password123</Text>
        </View>
      </View>
    );
  }

  return (
    <View>
      <View style={styles.profileCard}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{user.avatarInitials}</Text></View>
        <View>
          <Text style={styles.detailName}>{user.name}</Text>
          <Text style={styles.subtle}>{user.email}</Text>
        </View>
      </View>
      <FormPanel title="Profile">
        <Input label="Name" value={authForm.name} onChangeText={(name) => onAuthForm({ name })} />
        <Input label="Email" value={authForm.email} onChangeText={(email) => onAuthForm({ email })} />
        <Input label="Phone" value={authForm.phone} onChangeText={(phone) => onAuthForm({ phone })} />
        <Input label="Address" value={authForm.address} onChangeText={(address) => onAuthForm({ address })} />
        <Input label="Postal code" value={authForm.postalCode} onChangeText={(postalCode) => onAuthForm({ postalCode })} />
        <View style={styles.stickyActions}>
          <Pressable style={styles.primaryAction} onPress={() => onProfileSave({ name: authForm.name, email: authForm.email, phone: authForm.phone, address: authForm.address, postalCode: authForm.postalCode })}>
            {busy === 'profile' ? <ActivityIndicator color="#fff" /> : <IconLabel name="save-outline" label="Save Profile" color="#fff" textStyle={styles.primaryActionText} />}
          </Pressable>
          <Pressable style={styles.secondaryAction} onPress={onLogout}>
            <IconLabel name="log-out-outline" label="Logout" color="#ee4d2d" textStyle={styles.secondaryActionText} />
          </Pressable>
        </View>
      </FormPanel>
      <View style={styles.panel}>
        <Summary label="Available vouchers" value={String(vouchers.length)} />
        <Summary label="Wishlist" value={String(wishlistCount)} />
        <Summary label="Return requests" value={String(returns.length)} />
      </View>
      <SectionTitle title="Recent Orders" detail={`${orders.length} total`} />
      {orders.length === 0 ? <EmptyState title="No orders yet" /> : orders.slice(0, 8).map((order) => (
        <View key={order.id} style={styles.orderCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.panelTitle}>Order #{order.id}</Text>
            <Text style={styles.price}>{money(order.total)}</Text>
          </View>
          <Text style={styles.subtle}>{order.status} | {order.paymentStatus}</Text>
          <Text style={styles.subtle}>{order.items.map((item) => `${item.quantity}x ${item.productName}`).join(', ')}</Text>
          {order.status === 'Shipped' && (
            <Pressable style={styles.secondaryAction} onPress={() => onOrderStatus(order, 'Delivered')}>
              <IconLabel name="checkmark-done-outline" label="Received" color="#ee4d2d" textStyle={styles.secondaryActionText} />
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}

function SectionTitle({ title, detail }: { title: string; detail?: string }) {
  return (
    <View style={styles.sectionTitle}>
      <Text style={styles.sectionHeading}>{title}</Text>
      {detail ? <Text style={styles.subtle}>{detail}</Text> : null}
    </View>
  );
}

function FormPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.panel}>
      <Text style={styles.panelTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Input({ label, value, onChangeText, multiline = false }: { label: string; value: string; onChangeText: (value: string) => void; multiline?: boolean }) {
  return (
    <View style={styles.inputGroup}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput value={value} onChangeText={onChangeText} multiline={multiline} style={[styles.input, multiline && styles.textArea]} />
    </View>
  );
}

function Summary({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.rowBetween}>
      <Text style={strong ? styles.summaryStrong : styles.subtle}>{label}</Text>
      <Text style={strong ? styles.summaryStrong : styles.panelTitle}>{value}</Text>
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.subtle}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

function EmptyState({ title }: { title: string }) {
  return (
    <View style={styles.emptyState}>
      <Ionicons name="file-tray-outline" size={30} color="#94a3b8" />
      <Text style={styles.subtle}>{title}</Text>
    </View>
  );
}

function SkeletonProduct() {
  return <View style={styles.productCard}><SkeletonBlock style={styles.skeletonImage} /><SkeletonBlock style={styles.skeletonLine} /><SkeletonBlock style={styles.skeletonLineShort} /></View>;
}

function SkeletonVoucher() {
  return <View style={styles.voucher}><SkeletonBlock style={styles.skeletonLine} /><SkeletonBlock style={styles.skeletonLineShort} /></View>;
}

function SkeletonMetric() {
  return <View style={styles.metric}><SkeletonBlock style={styles.skeletonLineShort} /><SkeletonBlock style={styles.skeletonLine} /></View>;
}

function SkeletonChat({ mine }: { mine: boolean }) {
  return <View style={[styles.chatBubble, mine && styles.chatMine]}><SkeletonBlock style={styles.skeletonLine} /><SkeletonBlock style={styles.skeletonLineShort} /></View>;
}

function SkeletonBlock({ style }: { style: StyleProp<ViewStyle> }) {
  const shimmer = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 760, easing: Easing.inOut(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(shimmer, { toValue: 0, duration: 760, easing: Easing.inOut(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [shimmer]);
  return <Animated.View style={[style, { opacity: shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.52, 1] }) }]} />;
}

function IconLabel({ name, label, color, size = 16, textStyle }: { name: IconName; label: string; color: string; size?: number; textStyle?: StyleProp<TextStyle> }) {
  return (
    <View style={styles.iconLabel}>
      <Ionicons name={name} size={size} color={color} />
      <Text style={textStyle}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f7f8fa' },
  app: { flex: 1 },
  topbar: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#edf0f3', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: '#ee4d2d', fontSize: 22, fontWeight: '900' },
  subtle: { color: '#64748b', fontSize: 12 },
  iconLabel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  cartButton: { width: 46, minHeight: 42, borderRadius: 14, backgroundColor: '#fff1eb', alignItems: 'center', justifyContent: 'center', position: 'relative' },
  cartBadge: { position: 'absolute', top: -5, right: -4, minWidth: 19, height: 19, borderRadius: 10, color: '#fff', backgroundColor: '#ee4d2d', textAlign: 'center', fontSize: 11, lineHeight: 19, overflow: 'hidden' },
  progress: { height: 3, backgroundColor: '#fee4d7', overflow: 'hidden' },
  progressBar: { width: '44%', height: 3, backgroundColor: '#ee4d2d' },
  content: { flex: 1 },
  contentInner: { padding: 12, paddingBottom: 96 },
  searchRow: { flexDirection: 'row', gap: 8, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#ebeef2', padding: 8, alignItems: 'center' },
  searchInput: { flex: 1, minHeight: 38, paddingHorizontal: 8 },
  smallButton: { borderRadius: 12, backgroundColor: '#f1f5f9', paddingHorizontal: 12, minHeight: 38, justifyContent: 'center' },
  smallButtonText: { color: '#334155', fontWeight: '800' },
  panel: { backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#ebeef2', padding: 14, marginTop: 12, gap: 10 },
  panelTitle: { color: '#111827', fontSize: 16, fontWeight: '900' },
  hero: { minHeight: 132, borderRadius: 16, padding: 20, marginTop: 12, backgroundColor: '#ee4d2d', justifyContent: 'center' },
  heroEyebrow: { color: '#fff', fontWeight: '900' },
  heroTitle: { color: '#fff', fontWeight: '900', fontSize: 25, lineHeight: 29, maxWidth: 280 },
  quickGrid: { flexDirection: 'row', gap: 8, marginTop: 12 },
  quick: { flex: 1, minHeight: 76, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#ebeef2', justifyContent: 'center', alignItems: 'center', gap: 6 },
  quickText: { color: '#334155', fontWeight: '800', fontSize: 12 },
  hScroll: { marginTop: 12 },
  voucher: { width: 188, minHeight: 86, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: '#ee4d2d', backgroundColor: '#fff', padding: 12, marginRight: 8 },
  voucherTitle: { color: '#111827', fontWeight: '900' },
  voucherCode: { color: '#ee4d2d', fontWeight: '900', marginTop: 6 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5e7eb', marginRight: 8 },
  chipActive: { backgroundColor: '#fff1eb', borderColor: '#ee4d2d' },
  chipText: { color: '#475569', fontWeight: '800' },
  chipTextActive: { color: '#ee4d2d' },
  segmentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  segment: { paddingHorizontal: 11, paddingVertical: 9, borderRadius: 12, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e5e7eb' },
  segmentActive: { backgroundColor: '#fff1eb', borderColor: '#ee4d2d' },
  segmentText: { color: '#475569', fontWeight: '800', fontSize: 12 },
  segmentTextActive: { color: '#ee4d2d' },
  sectionTitle: { marginTop: 18, marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  sectionHeading: { fontSize: 22, fontWeight: '900', color: '#111827' },
  productGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  productCard: { width: '48.5%', borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#ebeef2', overflow: 'hidden' },
  productImage: { width: '100%', aspectRatio: 1, backgroundColor: '#e5e7eb' },
  shippingPill: { position: 'absolute', top: 8, left: 8, color: '#fff', backgroundColor: 'rgba(15,23,42,0.68)', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3, overflow: 'hidden', fontSize: 11 },
  productBody: { padding: 10, gap: 4 },
  productName: { color: '#111827', fontWeight: '800', fontSize: 14 },
  rating: { color: '#f59e0b', fontSize: 12, fontWeight: '700' },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  price: { color: '#ee4d2d', fontWeight: '900' },
  addButton: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#fff1eb', alignItems: 'center', justifyContent: 'center' },
  addButtonText: { color: '#ee4d2d', fontSize: 22, fontWeight: '900', marginTop: -2 },
  detailImage: { width: '100%', height: 380, borderRadius: 18, backgroundColor: '#e5e7eb' },
  detailActions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -54, paddingHorizontal: 12 },
  detailPrice: { color: '#ee4d2d', fontSize: 28, fontWeight: '900' },
  detailName: { color: '#111827', fontSize: 22, fontWeight: '900' },
  description: { color: '#475569', lineHeight: 20 },
  quantityRow: { marginTop: 12, backgroundColor: '#fff', borderRadius: 14, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', overflow: 'hidden' },
  stepperButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f8fafc' },
  quantityText: { minWidth: 34, textAlign: 'center', fontWeight: '900' },
  stickyActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  primaryAction: { minHeight: 50, borderRadius: 14, backgroundColor: '#ee4d2d', alignItems: 'center', justifyContent: 'center', flex: 1 },
  primaryActionText: { color: '#fff', fontWeight: '900' },
  secondaryAction: { minHeight: 46, borderRadius: 14, backgroundColor: '#fff1eb', alignItems: 'center', justifyContent: 'center', flex: 1, paddingHorizontal: 12 },
  secondaryActionText: { color: '#ee4d2d', fontWeight: '900' },
  disabled: { backgroundColor: '#cbd5e1' },
  cartItem: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 10, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#ebeef2', marginBottom: 10 },
  cartImage: { width: 78, height: 78, borderRadius: 12 },
  flex: { flex: 1 },
  inputGroup: { gap: 6 },
  inputLabel: { color: '#475569', fontWeight: '800', fontSize: 12 },
  input: { borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', paddingHorizontal: 12, minHeight: 44, backgroundColor: '#fff' },
  textArea: { minHeight: 92, textAlignVertical: 'top', paddingTop: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, paddingVertical: 6 },
  summaryStrong: { color: '#111827', fontSize: 18, fontWeight: '900' },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { width: '48.5%', minHeight: 78, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#ebeef2', padding: 12, justifyContent: 'center' },
  metricValue: { color: '#111827', fontSize: 18, fontWeight: '900' },
  imagePicker: { minHeight: 210, borderRadius: 14, borderWidth: 1, borderColor: '#ee4d2d', borderStyle: 'dashed', backgroundColor: '#fff7ed', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  imagePickerEmpty: { alignItems: 'center', justifyContent: 'center', gap: 8 },
  imagePickerText: { color: '#ee4d2d', fontWeight: '900' },
  uploadPreview: { width: '100%', height: 230 },
  sellerRow: { flexDirection: 'row', gap: 10, alignItems: 'center', padding: 10, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#ebeef2', marginBottom: 10 },
  sellerImage: { width: 64, height: 64, borderRadius: 12 },
  sellerActions: { gap: 6, alignItems: 'flex-end' },
  actionPill: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 10, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e5e7eb' },
  actionPillText: { color: '#334155', fontSize: 12, fontWeight: '800' },
  orderCard: { padding: 12, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#ebeef2', marginBottom: 10, gap: 8 },
  chatScreen: { minHeight: 620 },
  chatBubble: { maxWidth: '84%', alignSelf: 'flex-start', padding: 11, borderRadius: 14, backgroundColor: '#fff', marginBottom: 8 },
  chatMine: { alignSelf: 'flex-end', backgroundColor: '#ee4d2d' },
  chatSender: { color: '#64748b', fontSize: 11, fontWeight: '900' },
  chatText: { color: '#111827' },
  chatMineText: { color: '#fff' },
  chatComposer: { flexDirection: 'row', gap: 8, marginTop: 12 },
  chatInput: { flex: 1, minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: '#e5e7eb', backgroundColor: '#fff', paddingHorizontal: 12 },
  sendButton: { minWidth: 72, borderRadius: 14, backgroundColor: '#ee4d2d', alignItems: 'center', justifyContent: 'center' },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#fff', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#ebeef2' },
  avatar: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#0f766e', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: '900' },
  emptyState: { minHeight: 150, borderRadius: 14, borderWidth: 1, borderColor: '#cbd5e1', borderStyle: 'dashed', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  tabbar: { position: 'absolute', left: 0, right: 0, bottom: 0, minHeight: 70, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#ebeef2', flexDirection: 'row' },
  tabButton: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { color: '#64748b', fontSize: 12, fontWeight: '800' },
  tabLabelActive: { color: '#ee4d2d' },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.86 },
  flyImage: { position: 'absolute', zIndex: 50, right: 46, bottom: 88, width: 64, height: 64, borderRadius: 18, borderWidth: 2, borderColor: '#fff' },
  skeletonImage: { width: '100%', aspectRatio: 1, backgroundColor: '#e5e7eb' },
  skeletonLine: { height: 12, borderRadius: 6, backgroundColor: '#e5e7eb', margin: 10 },
  skeletonLineShort: { width: '58%', height: 12, borderRadius: 6, backgroundColor: '#e5e7eb', marginHorizontal: 10, marginBottom: 10 },
});
