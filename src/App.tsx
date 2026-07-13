import { useEffect, useMemo, useRef, useState } from 'react'
import type React from 'react'
import {
  Bell,
  Camera,
  CheckCircle2,
  ChevronLeft,
  CreditCard,
  EyeOff,
  Heart,
  Home,
  LoaderCircle,
  MapPin,
  MessageCircle,
  PackageCheck,
  PackagePlus,
  Pencil,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Star,
  Store,
  TicketPercent,
  Trash2,
  Truck,
  Upload,
  User,
  WalletCards,
} from 'lucide-react'
import './App.css'

type Tab = 'home' | 'cart' | 'seller' | 'chat' | 'me'

type Product = {
  id: number
  name: string
  category: string
  description: string
  sellerName: string
  price: number
  originalPrice?: number
  stock: number
  imageUrl: string
  shippingLabel: string
  rating: number
  sold: number
  isActive?: boolean
}

type Voucher = {
  id: number
  code: string
  title: string
  description: string
  minimumSpend: number
  discountAmount: number
}

type ChatMessage = {
  id: number
  sender: string
  message: string
  createdAt: string
}

type SellerSummary = {
  productCount: number
  activeListings: number
  totalSold: number
  revenue: number
  pendingShipments: number
  lowStock: number
}

type CartLine = {
  product: Product
  quantity: number
}

type Order = {
  id: number
  buyerName: string
  phone: string
  email: string
  address: string
  paymentMethod: string
  shippingMethod: string
  voucherCode?: string
  discount: number
  shippingFee: number
  status: string
  paymentStatus: string
  trackingNumber: string
  total: number
  createdAt: string
  items: Array<{
    id: number
    productId: number
    productName: string
    quantity: number
    unitPrice: number
  }>
}

type ProductReview = {
  id: number
  productId: number
  productName: string
  buyerName: string
  rating: number
  comment: string
  createdAt: string
}

type ReturnRequest = {
  id: number
  orderId: number
  buyerName: string
  reason: string
  status: string
  createdAt: string
}

type CheckoutForm = {
  buyerName: string
  phone: string
  email: string
  address: string
  postalCode: string
  shippingMethod: string
  paymentMethod: string
  voucherCode: string
}

type OrderFilter = 'all' | 'pay' | 'ship' | 'receive' | 'review'

type SortMode = 'featured' | 'price-low' | 'price-high' | 'top-sold'

type FlyToCart = {
  id: number
  imageUrl: string
  startX: number
  startY: number
  midX: number
  midY: number
  deltaX: number
  deltaY: number
}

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
]

const fallbackVouchers: Voucher[] = [
  { id: 1, code: 'FREESHIP', title: 'Free Shipping', description: 'No shipping fee on eligible items', minimumSpend: 10, discountAmount: 3 },
  { id: 2, code: 'MEGA7', title: 'Mega Sale', description: '$7 off orders above $60', minimumSpend: 60, discountAmount: 7 },
]

const categories = ['All', 'Electronics', 'Fashion', 'Home', 'Beauty', 'Groceries', 'Sports']

function formatMoney(value: number) {
  return new Intl.NumberFormat('en-SG', { style: 'currency', currency: 'SGD' }).format(value)
}

function App() {
  const cartButtonRef = useRef<HTMLButtonElement | null>(null)
  const [tab, setTab] = useState<Tab>('home')
  const [products, setProducts] = useState<Product[]>(fallbackProducts)
  const [sellerProducts, setSellerProducts] = useState<Product[]>(fallbackProducts)
  const [vouchers, setVouchers] = useState<Voucher[]>(fallbackVouchers)
  const [chat, setChat] = useState<ChatMessage[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [reviews, setReviews] = useState<ProductReview[]>([])
  const [returns, setReturns] = useState<ReturnRequest[]>([])
  const [sellerSummary, setSellerSummary] = useState<SellerSummary>({
    productCount: 0,
    activeListings: 0,
    totalSold: 0,
    revenue: 0,
    pendingShipments: 0,
    lowStock: 0,
  })
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [query, setQuery] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [sortMode, setSortMode] = useState<SortMode>('featured')
  const [maxPrice, setMaxPrice] = useState('100')
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [cart, setCart] = useState<CartLine[]>([])
  const [wishlist, setWishlist] = useState<number[]>([])
  const [followedShops, setFollowedShops] = useState<string[]>([])
  const [showNotifications, setShowNotifications] = useState(false)
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all')
  const [isBooting, setIsBooting] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isCheckingOut, setIsCheckingOut] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [busyAction, setBusyAction] = useState('')
  const [flyToCart, setFlyToCart] = useState<FlyToCart | null>(null)
  const [cartPulse, setCartPulse] = useState(false)
  const [toast, setToast] = useState('Connected to demo data while API starts')
  const [upload, setUpload] = useState({
    name: '',
    category: 'Electronics',
    price: '19.90',
    originalPrice: '29.90',
    stock: '50',
    sellerName: 'My Shop',
    shippingLabel: 'Free shipping',
    description: '',
  })
  const [productImageFile, setProductImageFile] = useState<File | null>(null)
  const [productImagePreview, setProductImagePreview] = useState('')
  const [editingProductId, setEditingProductId] = useState<number | null>(null)
  const [editingImageUrl, setEditingImageUrl] = useState('')
  const [checkoutForm, setCheckoutForm] = useState<CheckoutForm>({
    buyerName: 'Tian Sheng',
    phone: '+65 9000 0000',
    email: 'buyer@example.com',
    address: '1 Marketplace Avenue',
    postalCode: '018956',
    shippingMethod: 'Standard',
    paymentMethod: 'PayNow',
    voucherCode: '',
  })
  const [chatText, setChatText] = useState('')

  const filteredProducts = useMemo(() => {
    const cappedProducts = products.filter((product) => {
      const matchesCategory = selectedCategory === 'All' || product.category === selectedCategory
      const matchesPrice = Number.isNaN(Number(maxPrice)) || product.price <= Number(maxPrice)
      const haystack = `${product.name} ${product.description} ${product.sellerName}`.toLowerCase()
      return matchesCategory && matchesPrice && haystack.includes(query.toLowerCase())
    })

    return cappedProducts.toSorted((a, b) => {
      if (sortMode === 'price-low') return a.price - b.price
      if (sortMode === 'price-high') return b.price - a.price
      if (sortMode === 'top-sold') return b.sold - a.sold
      return b.rating - a.rating
    })
  }, [products, query, selectedCategory, maxPrice, sortMode])

  const subtotal = cart.reduce((sum, line) => sum + line.product.price * line.quantity, 0)
  const bestVoucher = vouchers.find((voucher) => voucher.code === checkoutForm.voucherCode && subtotal >= voucher.minimumSpend)
    ?? vouchers.find((voucher) => subtotal >= voucher.minimumSpend)
  const discount = bestVoucher?.discountAmount ?? 0
  const shippingFee = checkoutForm.shippingMethod === 'Express' ? 4.9 : checkoutForm.shippingMethod === 'Pickup' ? 0 : 1.9
  const total = Math.max(0, subtotal + shippingFee - discount)

  useEffect(() => {
    void refreshData()
  }, [])

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const button = (event.target as Element | null)?.closest('button')
      if (!button || button.disabled) return

      button.classList.add('tap-active')
      window.setTimeout(() => {
        button.classList.remove('tap-active')
      }, 260)
    }

    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])

  async function refreshData() {
    setIsRefreshing(true)
    try {
      const [productResponse, sellerProductResponse, voucherResponse, chatResponse, summaryResponse, orderResponse, reviewResponse, returnResponse] = await Promise.all([
        fetch('/api/products'),
        fetch('/api/seller/products'),
        fetch('/api/vouchers'),
        fetch('/api/chat'),
        fetch('/api/seller/summary'),
        fetch('/api/orders'),
        fetch('/api/reviews'),
        fetch('/api/returns'),
      ])

      if (productResponse.ok) setProducts(await productResponse.json())
      if (sellerProductResponse.ok) setSellerProducts(await sellerProductResponse.json())
      if (voucherResponse.ok) setVouchers(await voucherResponse.json())
      if (chatResponse.ok) setChat(await chatResponse.json())
      if (summaryResponse.ok) setSellerSummary(await summaryResponse.json())
      if (orderResponse.ok) setOrders(await orderResponse.json())
      if (reviewResponse.ok) setReviews(await reviewResponse.json())
      if (returnResponse.ok) setReturns(await returnResponse.json())
      setToast('Live SQL Server data loaded')
    } catch {
      setToast('API offline, showing built-in demo catalog')
    } finally {
      setIsBooting(false)
      setIsRefreshing(false)
    }
  }

  function playFlyToCart(product: Product, origin?: DOMRect) {
    const cartRect = cartButtonRef.current?.getBoundingClientRect()
    if (!cartRect) return

    const startX = origin ? origin.left + origin.width / 2 : window.innerWidth / 2
    const startY = origin ? origin.top + origin.height / 2 : window.innerHeight / 2
    const endX = cartRect.left + cartRect.width / 2
    const endY = cartRect.top + cartRect.height / 2
    const deltaX = endX - startX
    const deltaY = endY - startY
    const id = Date.now()

    setFlyToCart({
      id,
      imageUrl: product.imageUrl,
      startX,
      startY,
      midX: deltaX * 0.58,
      midY: deltaY - 130,
      deltaX,
      deltaY,
    })
    window.setTimeout(() => {
      setFlyToCart((current) => current?.id === id ? null : current)
      setCartPulse(true)
      window.setTimeout(() => setCartPulse(false), 360)
    }, 1180)
  }

  function addToCart(product: Product, quantity = 1, origin?: DOMRect) {
    playFlyToCart(product, origin)
    setCart((current) => {
      const existing = current.find((line) => line.product.id === product.id)
      if (existing) {
        return current.map((line) =>
          line.product.id === product.id ? { ...line, quantity: line.quantity + quantity } : line,
        )
      }
      return [...current, { product, quantity }]
    })
    setToast(`${product.name} added to cart`)
  }

  function buyNow(product: Product, quantity = 1, origin?: DOMRect) {
    addToCart(product, quantity, origin)
    setSelectedProduct(null)
    setTab('cart')
    setToast(`${product.name} is ready for checkout`)
  }

  function toggleWishlist(product: Product) {
    setWishlist((current) =>
      current.includes(product.id) ? current.filter((id) => id !== product.id) : [...current, product.id],
    )
    setToast(`${product.name} ${wishlist.includes(product.id) ? 'removed from' : 'added to'} wishlist`)
  }

  function openShop(sellerName: string) {
    setSelectedProduct(null)
    setQuery(sellerName)
    setSelectedCategory('All')
    setTab('home')
    setToast(`Showing products from ${sellerName}`)
  }

  function chatWithSeller(sellerName: string) {
    setSelectedProduct(null)
    setTab('chat')
    setChatText(`Hi ${sellerName}, I want to ask about your product.`)
  }

  function followShop(sellerName: string) {
    setFollowedShops((current) =>
      current.includes(sellerName) ? current.filter((shop) => shop !== sellerName) : [...current, sellerName],
    )
    setToast(`${sellerName} ${followedShops.includes(sellerName) ? 'unfollowed' : 'followed'}`)
  }

  function applyVoucher(voucher: Voucher) {
    setCheckoutForm((current) => ({ ...current, voucherCode: voucher.code }))
    setTab('cart')
    setToast(`${voucher.code} selected for checkout`)
  }

  function showOrderBucket(filter: OrderFilter) {
    setOrderFilter(filter)
    setTab('me')
    setToast(`Showing ${filter === 'all' ? 'all' : filter} orders`)
  }

  async function uploadProduct() {
    if (!productImageFile && !editingImageUrl) {
      setToast('Choose a product image before publishing')
      return
    }

    setIsUploading(true)

    try {
      let imageUrl = editingImageUrl
      if (productImageFile) {
        const imageForm = new FormData()
        imageForm.append('image', productImageFile)

        const imageResponse = await fetch('/api/uploads/product-image', {
          method: 'POST',
          body: imageForm,
        })

        if (!imageResponse.ok) {
          setToast(await imageResponse.text())
          return
        }

        const uploadedImage = await imageResponse.json()
        imageUrl = uploadedImage.imageUrl
      }

      const payload = {
        ...upload,
        price: Number(upload.price),
        originalPrice: Number(upload.originalPrice),
        stock: Number(upload.stock),
        imageUrl,
      }

      const response = await fetch(editingProductId ? `/api/products/${editingProductId}` : '/api/products', {
        method: editingProductId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        setToast('Product upload failed. Check API and SQL Server.')
        return
      }

      const product = await response.json()
      setProducts((current) => editingProductId ? current.map((item) => item.id === product.id ? product : item) : [product, ...current])
      setSellerProducts((current) => editingProductId ? current.map((item) => item.id === product.id ? product : item) : [product, ...current])
      setToast(editingProductId ? 'Product updated' : 'Product uploaded and listed')
      setUpload((current) => ({ ...current, name: '', description: '' }))
      setProductImageFile(null)
      setProductImagePreview('')
      setEditingProductId(null)
      setEditingImageUrl('')
      void refreshData()
    } finally {
      setIsUploading(false)
    }
  }

  async function checkout() {
    if (cart.length === 0) return
    if (!checkoutForm.buyerName.trim() || !checkoutForm.phone.trim() || !checkoutForm.address.trim()) {
      setToast('Name, phone, and delivery address are required')
      return
    }

    setIsCheckingOut(true)

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...checkoutForm,
          voucherCode: bestVoucher?.code ?? null,
          items: cart.map((line) => ({ productId: line.product.id, quantity: line.quantity })),
        }),
      })

      if (!response.ok) throw new Error('checkout failed')
      const order = await response.json()
      setCart([])
      setOrders((current) => [order, ...current])
      setToast(`Order #${order.id} placed. Tracking ${order.trackingNumber}`)
      void refreshData()
    } catch {
      setToast('Checkout failed. Start the API and SQL Server.')
    } finally {
      setIsCheckingOut(false)
    }
  }

  async function sendMessage() {
    if (!chatText.trim()) return

    const pendingMessage: ChatMessage = {
      id: Date.now(),
      sender: 'Customer',
      message: chatText,
      createdAt: new Date().toISOString(),
    }
    setChat((current) => [...current, pendingMessage])
    setChatText('')

    try {
      await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: 'Customer', message: pendingMessage.message }),
      })
      void refreshData()
    } catch {
      setToast('Message saved locally until API is online')
    }
  }

  async function restockProduct(product: Product) {
    const key = `restock-${product.id}`
    setBusyAction(key)
    const response = await fetch(`/api/products/${product.id}/stock`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stock: product.stock + 10 }),
    })

    if (!response.ok) {
      setToast('Restock failed')
      setBusyAction('')
      return
    }

    setToast(`${product.name} restocked by 10`)
    setBusyAction('')
    void refreshData()
  }

  async function hideProduct(product: Product) {
    const key = `hide-${product.id}`
    setBusyAction(key)
    const response = await fetch(`/api/products/${product.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: false }),
    })

    if (!response.ok) {
      setToast('Unable to hide listing')
      setBusyAction('')
      return
    }

    setProducts((current) => current.filter((item) => item.id !== product.id))
    setSellerProducts((current) => current.map((item) => item.id === product.id ? { ...item, isActive: false } : item))
    setToast(`${product.name} hidden from storefront`)
    setBusyAction('')
    void refreshData()
  }

  async function showProduct(product: Product) {
    const key = `show-${product.id}`
    setBusyAction(key)
    const response = await fetch(`/api/products/${product.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: true }),
    })

    if (!response.ok) {
      setToast('Unable to publish listing')
      setBusyAction('')
      return
    }

    setToast(`${product.name} published to storefront`)
    setBusyAction('')
    void refreshData()
  }

  async function deleteProduct(product: Product) {
    const key = `delete-${product.id}`
    setBusyAction(key)
    const response = await fetch(`/api/products/${product.id}`, { method: 'DELETE' })

    if (!response.ok) {
      setToast('Unable to remove listing')
      setBusyAction('')
      return
    }

    setProducts((current) => current.filter((item) => item.id !== product.id))
    setSellerProducts((current) => current.map((item) => item.id === product.id ? { ...item, isActive: false } : item))
    setToast(`${product.name} removed from active listings`)
    setBusyAction('')
    void refreshData()
  }

  async function updateOrderStatus(order: Order, status: string) {
    const key = `order-${order.id}-${status}`
    setBusyAction(key)
    const response = await fetch(`/api/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })

    if (!response.ok) {
      setToast('Order update failed')
      setBusyAction('')
      return
    }

    setToast(`Order #${order.id} marked ${status}`)
    setBusyAction('')
    void refreshData()
  }

  async function createReview(order: Order) {
    const firstItem = order.items[0]
    if (!firstItem) return

    const response = await fetch('/api/reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: firstItem.productId,
        buyerName: order.buyerName,
        rating: 5,
        comment: 'Good product and smooth delivery.',
      }),
    })

    if (!response.ok) {
      setToast('Unable to save review')
      return
    }

    setToast(`Review added for ${firstItem.productName}`)
    void refreshData()
  }

  async function requestReturn(order: Order) {
    const response = await fetch('/api/returns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: order.id,
        reason: 'Customer requested return from order page.',
      }),
    })

    if (!response.ok) {
      setToast('Unable to request return')
      return
    }

    setToast(`Return requested for order #${order.id}`)
    void refreshData()
  }

  async function updateReturnStatus(returnRequest: ReturnRequest, status: string) {
    const key = `return-${returnRequest.id}-${status}`
    setBusyAction(key)
    const response = await fetch(`/api/returns/${returnRequest.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })

    if (!response.ok) {
      setToast('Unable to update return request')
      setBusyAction('')
      return
    }

    setToast(`Return #${returnRequest.id} ${status.toLowerCase()}`)
    setBusyAction('')
    void refreshData()
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <ShoppingBag size={24} />
          <span>MarketPlace</span>
        </div>
        <div className="header-actions">
          <button className="icon-button" type="button" aria-label="Notifications" onClick={() => setShowNotifications((current) => !current)}>
            <Bell size={20} />
            {orders.length > 0 && <span className="badge">{orders.length}</span>}
          </button>
          <button ref={cartButtonRef} className={cartPulse ? 'icon-button cart-pulse' : 'icon-button'} type="button" aria-label="Cart" onClick={() => setTab('cart')}>
            <ShoppingCart size={20} />
            {cart.length > 0 && <span className="badge">{cart.length}</span>}
          </button>
        </div>
      </header>

      {flyToCart && (
        <img
          className="fly-to-cart"
          src={flyToCart.imageUrl}
          alt=""
          style={{
            '--fly-start-x': `${flyToCart.startX}px`,
            '--fly-start-y': `${flyToCart.startY}px`,
            '--fly-mid-x': `${flyToCart.midX}px`,
            '--fly-mid-y': `${flyToCart.midY}px`,
            '--fly-delta-x': `${flyToCart.deltaX}px`,
            '--fly-delta-y': `${flyToCart.deltaY}px`,
          } as React.CSSProperties}
        />
      )}

      {showNotifications && (
        <section className="notification-panel">
          <strong>Activity</strong>
          <button type="button" onClick={() => { setShowNotifications(false); setTab('me') }}>
            {orders.length} order updates
          </button>
          <button type="button" onClick={() => { setShowNotifications(false); setTab('seller') }}>
            {sellerSummary.pendingShipments} shipments need action
          </button>
          <button type="button" onClick={() => { setShowNotifications(false); setTab('cart') }}>
            {cart.length} cart lines waiting
          </button>
        </section>
      )}

      <section className={isRefreshing ? 'status-strip loading' : 'status-strip'}>
        <span>{isRefreshing ? 'Syncing latest marketplace data...' : toast}</span>
        <button type="button" disabled={isRefreshing} onClick={() => void refreshData()}>
          {isRefreshing ? <LoaderCircle className="spin" size={16} /> : null}
          Refresh
        </button>
      </section>

      {selectedProduct ? (
        <ProductDetail
          product={selectedProduct}
          wishlisted={wishlist.includes(selectedProduct.id)}
          followed={followedShops.includes(selectedProduct.sellerName)}
          reviews={reviews.filter((review) => review.productId === selectedProduct.id)}
          onBack={() => setSelectedProduct(null)}
          onAdd={addToCart}
          onBuy={buyNow}
          onWishlist={toggleWishlist}
          onChatSeller={chatWithSeller}
          onOpenShop={openShop}
          onFollowShop={followShop}
        />
      ) : (
        <>
          {tab === 'home' && (
            <HomeView
              products={filteredProducts}
              loading={isBooting}
              vouchers={vouchers}
              categories={categories}
              selectedCategory={selectedCategory}
              query={query}
              showFilters={showFilters}
              sortMode={sortMode}
              maxPrice={maxPrice}
              wishlist={wishlist}
              onQuery={setQuery}
              onToggleFilters={() => setShowFilters((current) => !current)}
              onSort={setSortMode}
              onMaxPrice={setMaxPrice}
              onCategory={setSelectedCategory}
              onOpen={setSelectedProduct}
              onAdd={addToCart}
              onVoucher={applyVoucher}
              onQuick={(target) => {
                if (target === 'ship') setSelectedCategory('All')
                if (target === 'voucher') setTab('cart')
                if (target === 'orders') showOrderBucket('all')
                if (target === 'mall') {
                  setQuery('SG')
                  setToast('Showing mall and local shops')
                }
              }}
            />
          )}
          {tab === 'cart' && (
            <CartView
              cart={cart}
              vouchers={vouchers}
              loading={isBooting}
              subtotal={subtotal}
              discount={discount}
              shippingFee={shippingFee}
              total={total}
              checkoutForm={checkoutForm}
              setCheckoutForm={setCheckoutForm}
              bestVoucher={bestVoucher}
              isCheckingOut={isCheckingOut}
              onQuantity={(productId, quantity) =>
                setCart((current) =>
                  current
                    .map((line) => (line.product.id === productId ? { ...line, quantity } : line))
                    .filter((line) => line.quantity > 0),
                )
              }
              onCheckout={checkout}
            />
          )}
          {tab === 'seller' && (
            <SellerView
              upload={upload}
              setUpload={setUpload}
              imagePreview={productImagePreview}
              editingProductId={editingProductId}
              isUploading={isUploading}
              busyAction={busyAction}
              onImageChange={(file) => {
                setProductImageFile(file)
                setProductImagePreview(file ? URL.createObjectURL(file) : '')
              }}
              summary={sellerSummary}
              products={sellerProducts}
              orders={orders}
              returns={returns}
              loading={isBooting}
              onUpload={uploadProduct}
              onRestock={restockProduct}
              onHide={hideProduct}
              onShow={showProduct}
              onDelete={deleteProduct}
              onEdit={(product) => {
                setUpload({
                  name: product.name,
                  category: product.category,
                  price: String(product.price),
                  originalPrice: String(product.originalPrice ?? product.price),
                  stock: String(product.stock),
                  sellerName: product.sellerName,
                  shippingLabel: product.shippingLabel,
                  description: product.description,
                })
                setEditingProductId(product.id)
                setEditingImageUrl(product.imageUrl)
                setProductImagePreview(product.imageUrl)
                setToast(`${product.name} loaded into the seller form`)
              }}
              onOrderStatus={updateOrderStatus}
              onReturnStatus={updateReturnStatus}
            />
          )}
          {tab === 'chat' && (
            <ChatView chat={chat} loading={isBooting} chatText={chatText} setChatText={setChatText} onSend={sendMessage} />
          )}
          {tab === 'me' && (
            <ProfileView
              vouchers={vouchers}
              cartCount={cart.length}
              orders={orders}
              returns={returns}
              loading={isBooting}
              orderFilter={orderFilter}
              followedShops={followedShops}
              wishlistCount={wishlist.length}
              onFilter={showOrderBucket}
              onCancel={(order) => updateOrderStatus(order, 'Cancelled')}
              onReceive={(order) => updateOrderStatus(order, 'Delivered')}
              onReview={createReview}
              onReturn={requestReturn}
              onWallet={() => setToast('Wallet is ready for payment gateway integration')}
              onReturns={() => setToast('Return request flow opens from delivered orders')}
            />
          )}
        </>
      )}

      <nav className="bottom-nav" aria-label="Primary">
        <NavButton active={tab === 'home'} icon={<Home size={21} />} label="Home" onClick={() => { setSelectedProduct(null); setShowNotifications(false); setTab('home') }} />
        <NavButton active={tab === 'cart'} icon={<ShoppingCart size={21} />} label="Cart" onClick={() => { setSelectedProduct(null); setShowNotifications(false); setTab('cart') }} />
        <NavButton active={tab === 'seller'} icon={<Store size={21} />} label="Seller" onClick={() => { setSelectedProduct(null); setShowNotifications(false); setTab('seller') }} />
        <NavButton active={tab === 'chat'} icon={<MessageCircle size={21} />} label="Chat" onClick={() => { setSelectedProduct(null); setShowNotifications(false); setTab('chat') }} />
        <NavButton active={tab === 'me'} icon={<User size={21} />} label="Me" onClick={() => { setSelectedProduct(null); setShowNotifications(false); setTab('me') }} />
      </nav>
    </main>
  )
}

function NavButton({ active, icon, label, onClick }: { active: boolean; icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button className={active ? 'nav-button active' : 'nav-button'} type="button" onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  )
}

function HomeView({
  products,
  loading,
  vouchers,
  categories: allCategories,
  selectedCategory,
  query,
  showFilters,
  sortMode,
  maxPrice,
  wishlist,
  onQuery,
  onToggleFilters,
  onSort,
  onMaxPrice,
  onCategory,
  onOpen,
  onAdd,
  onVoucher,
  onQuick,
}: {
  products: Product[]
  loading: boolean
  vouchers: Voucher[]
  categories: string[]
  selectedCategory: string
  query: string
  showFilters: boolean
  sortMode: SortMode
  maxPrice: string
  wishlist: number[]
  onQuery: (value: string) => void
  onToggleFilters: () => void
  onSort: (value: SortMode) => void
  onMaxPrice: (value: string) => void
  onCategory: (value: string) => void
  onOpen: (product: Product) => void
  onAdd: (product: Product, quantity?: number, origin?: DOMRect) => void
  onVoucher: (voucher: Voucher) => void
  onQuick: (target: 'ship' | 'voucher' | 'orders' | 'mall') => void
}) {
  return (
    <section className="screen home-screen">
      <div className="search-row">
        <Search size={19} />
        <input value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Search products, shops, deals" />
        <button type="button" aria-label="Filters" onClick={onToggleFilters}>
          <SlidersHorizontal size={19} />
        </button>
      </div>

      {showFilters && (
        <div className="filter-panel">
          <label className="field compact-field">
            <span>Sort</span>
            <select value={sortMode} onChange={(event) => onSort(event.target.value as SortMode)}>
              <option value="featured">Featured</option>
              <option value="price-low">Price low to high</option>
              <option value="price-high">Price high to low</option>
              <option value="top-sold">Top sold</option>
            </select>
          </label>
          <label className="field compact-field">
            <span>Max price</span>
            <input inputMode="decimal" value={maxPrice} onChange={(event) => onMaxPrice(event.target.value)} />
          </label>
          <button type="button" className="secondary-action" onClick={() => { onQuery(''); onCategory('All'); onMaxPrice('100'); onSort('featured') }}>
            <RotateCcw size={17} />
            Reset
          </button>
        </div>
      )}

      <div className="campaign-band">
        <div>
          <p>7.7 Mega Sale</p>
          <h1>Flash deals, vouchers, free shipping</h1>
        </div>
        <TicketPercent size={46} />
      </div>

      <div className="quick-grid">
        {loading ? (
          Array.from({ length: 4 }, (_, index) => <ActionSkeleton key={index} />)
        ) : (
          <>
            <MiniAction icon={<Truck size={20} />} label="Free Ship" onClick={() => onQuick('ship')} />
            <MiniAction icon={<TicketPercent size={20} />} label="Vouchers" onClick={() => onQuick('voucher')} />
            <MiniAction icon={<PackageCheck size={20} />} label="Orders" onClick={() => onQuick('orders')} />
            <MiniAction icon={<Store size={20} />} label="Mall" onClick={() => onQuick('mall')} />
          </>
        )}
      </div>

      <div className="voucher-row">
        {loading && Array.from({ length: 3 }, (_, index) => <VoucherSkeleton key={index} />)}
        {!loading && vouchers.map((voucher) => (
          <button className="voucher" type="button" key={voucher.id} onClick={() => onVoucher(voucher)}>
            <strong>{voucher.title}</strong>
            <span>{voucher.description}</span>
            <code>{voucher.code}</code>
          </button>
        ))}
      </div>

      <div className="chip-row">
        {allCategories.map((category) => (
          <button className={category === selectedCategory ? 'chip active' : 'chip'} type="button" key={category} onClick={() => onCategory(category)}>
            {category}
          </button>
        ))}
      </div>

      <div className="section-title">
        <h2>Daily Discover</h2>
        <span>{loading ? 'Loading...' : `${products.length} items`}</span>
      </div>
      <div className="product-grid">
        {loading && Array.from({ length: 4 }, (_, index) => <ProductSkeleton key={index} />)}
        {!loading && products.length === 0 && <EmptyState icon={<Search size={34} />} title="No products found" />}
        {products.map((product) => (
          <article className="product-card" key={product.id}>
            <button className="product-media" type="button" onClick={() => onOpen(product)}>
              <img src={product.imageUrl} alt={product.name} />
              <span>{product.shippingLabel}</span>
              {wishlist.includes(product.id) && <em>Wishlisted</em>}
            </button>
            <button className="product-info" type="button" onClick={() => onOpen(product)}>
              <h3>{product.name}</h3>
              <p>{product.sellerName}</p>
              <div className="rating-line"><Star size={14} fill="currentColor" /> {product.rating} | {product.sold} sold</div>
            </button>
            <div className="price-row">
              <strong>{formatMoney(product.price)}</strong>
              <button
                type="button"
                aria-label={`Add ${product.name} to cart`}
                onClick={(event) => onAdd(product, 1, event.currentTarget.closest('.product-card')?.getBoundingClientRect() ?? event.currentTarget.getBoundingClientRect())}
              >
                <Plus size={18} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

function ProductSkeleton() {
  return (
    <article className="product-card skeleton-card" aria-label="Loading product">
      <div className="skeleton-media"></div>
      <div className="skeleton-lines">
        <span></span>
        <span></span>
        <small></small>
      </div>
    </article>
  )
}

function ActionSkeleton() {
  return (
    <div className="mini-action skeleton-action" aria-label="Loading shortcut">
      <span></span>
      <small></small>
    </div>
  )
}

function VoucherSkeleton() {
  return (
    <div className="voucher skeleton-voucher" aria-label="Loading voucher">
      <span></span>
      <span></span>
      <small></small>
    </div>
  )
}

function MiniAction({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick?: () => void }) {
  return (
    <button className="mini-action" type="button" onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  )
}

function ProductDetail({
  product,
  wishlisted,
  followed,
  reviews,
  onBack,
  onAdd,
  onBuy,
  onWishlist,
  onChatSeller,
  onOpenShop,
  onFollowShop,
}: {
  product: Product
  wishlisted: boolean
  followed: boolean
  reviews: ProductReview[]
  onBack: () => void
  onAdd: (product: Product, quantity?: number, origin?: DOMRect) => void
  onBuy: (product: Product, quantity?: number, origin?: DOMRect) => void
  onWishlist: (product: Product) => void
  onChatSeller: (sellerName: string) => void
  onOpenShop: (sellerName: string) => void
  onFollowShop: (sellerName: string) => void
}) {
  const [quantity, setQuantity] = useState(1)

  return (
    <section className="screen detail-screen">
      <div className="detail-hero">
        <img src={product.imageUrl} alt={product.name} />
        <button className="floating-back" type="button" onClick={onBack} aria-label="Back">
          <ChevronLeft size={22} />
        </button>
        <button className={wishlisted ? 'floating-heart active' : 'floating-heart'} type="button" aria-label="Wishlist" onClick={() => onWishlist(product)}>
          <Heart size={20} fill={wishlisted ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="detail-content">
        <div className="price-block">
          <strong>{formatMoney(product.price)}</strong>
          {product.originalPrice && <span>{formatMoney(product.originalPrice)}</span>}
        </div>
        <h1>{product.name}</h1>
        <div className="detail-meta"><Star size={15} fill="currentColor" /> {product.rating} rating | {product.sold} sold | {product.stock} stock</div>
        <p>{product.description}</p>
        <div className="seller-panel">
          <Store size={22} />
          <div>
            <strong>{product.sellerName}</strong>
            <span>Chat now, follow shop, view all products</span>
          </div>
          <div className="seller-actions">
            <button type="button" onClick={() => onChatSeller(product.sellerName)}>Chat</button>
            <button type="button" onClick={() => onFollowShop(product.sellerName)}>{followed ? 'Following' : 'Follow'}</button>
            <button type="button" onClick={() => onOpenShop(product.sellerName)}>Shop</button>
          </div>
        </div>
        <div className="quantity-row">
          <span>Quantity</span>
          <div>
            <button type="button" onClick={() => setQuantity(Math.max(1, quantity - 1))}>-</button>
            <strong>{quantity}</strong>
            <button type="button" onClick={() => setQuantity(Math.min(product.stock, quantity + 1))}>+</button>
          </div>
        </div>
        <div className="sticky-actions">
          <button type="button" className="secondary-action" onClick={(event) => onAdd(product, quantity, event.currentTarget.getBoundingClientRect())}>Add to Cart</button>
          <button type="button" className="primary-action" onClick={(event) => onBuy(product, quantity, event.currentTarget.getBoundingClientRect())}>Buy Now</button>
        </div>
        <div className="review-panel">
          <div className="section-title">
            <h2>Ratings</h2>
            <span>{reviews.length} reviews</span>
          </div>
          {reviews.length === 0 && <p className="muted">No reviews yet</p>}
          {reviews.slice(0, 3).map((review) => (
            <article className="review-row" key={review.id}>
              <strong>{review.buyerName}</strong>
              <span>{'★'.repeat(review.rating)}</span>
              <p>{review.comment}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

function CartView({
  cart,
  vouchers,
  loading,
  subtotal,
  discount,
  shippingFee,
  total,
  checkoutForm,
  setCheckoutForm,
  bestVoucher,
  isCheckingOut,
  onQuantity,
  onCheckout,
}: {
  cart: CartLine[]
  vouchers: Voucher[]
  loading: boolean
  subtotal: number
  discount: number
  shippingFee: number
  total: number
  checkoutForm: CheckoutForm
  setCheckoutForm: React.Dispatch<React.SetStateAction<CheckoutForm>>
  bestVoucher?: Voucher
  isCheckingOut: boolean
  onQuantity: (productId: number, quantity: number) => void
  onCheckout: () => void
}) {
  return (
    <section className="screen">
      <div className="section-title">
        <h1>Cart</h1>
        <span>{cart.length} shops</span>
      </div>
      <div className="cart-list">
        {loading && Array.from({ length: 2 }, (_, index) => <RowSkeleton key={index} />)}
        {!loading && cart.length === 0 && <EmptyState icon={<ShoppingCart size={34} />} title="Your cart is empty" />}
        {!loading && cart.map((line) => (
          <article className="cart-item" key={line.product.id}>
            <img src={line.product.imageUrl} alt={line.product.name} />
            <div>
              <h3>{line.product.name}</h3>
              <span>{line.product.sellerName}</span>
              <strong>{formatMoney(line.product.price)}</strong>
            </div>
            <div className="stepper">
              <button type="button" onClick={() => onQuantity(line.product.id, line.quantity - 1)}>-</button>
              <span>{line.quantity}</span>
              <button type="button" onClick={() => onQuantity(line.product.id, line.quantity + 1)}>+</button>
            </div>
          </article>
        ))}
      </div>
      <div className="checkout-panel">
        <div className="panel-heading">
          <MapPin size={21} />
          <h2>Delivery Details</h2>
        </div>
        <FormInput label="Full name" value={checkoutForm.buyerName} onChange={(value) => setCheckoutForm((current) => ({ ...current, buyerName: value }))} />
        <div className="form-grid">
          <FormInput label="Phone" value={checkoutForm.phone} onChange={(value) => setCheckoutForm((current) => ({ ...current, phone: value }))} />
          <FormInput label="Email" value={checkoutForm.email} onChange={(value) => setCheckoutForm((current) => ({ ...current, email: value }))} />
        </div>
        <FormInput label="Address" value={checkoutForm.address} onChange={(value) => setCheckoutForm((current) => ({ ...current, address: value }))} />
        <div className="form-grid">
          <FormInput label="Postal code" value={checkoutForm.postalCode} onChange={(value) => setCheckoutForm((current) => ({ ...current, postalCode: value }))} />
          <label className="field">
            <span>Shipping</span>
            <select value={checkoutForm.shippingMethod} onChange={(event) => setCheckoutForm((current) => ({ ...current, shippingMethod: event.target.value }))}>
              <option>Standard</option>
              <option>Express</option>
              <option>Pickup</option>
            </select>
          </label>
        </div>
      </div>
      <div className="checkout-panel">
        <div className="panel-heading">
          <WalletCards size={21} />
          <h2>Payment</h2>
        </div>
        <div className="payment-grid">
          {['PayNow', 'Card', 'Cash on Delivery'].map((method) => (
            <button
              className={checkoutForm.paymentMethod === method ? 'payment-option active' : 'payment-option'}
              type="button"
              key={method}
              onClick={() => setCheckoutForm((current) => ({ ...current, paymentMethod: method }))}
            >
              <CreditCard size={18} />
              <span>{method}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="checkout-panel">
        <div className="applied-voucher">
          <TicketPercent size={19} />
          <span>{bestVoucher ? `${bestVoucher.code} applied` : `${vouchers.length} vouchers available`}</span>
        </div>
        <label className="field">
          <span>Voucher</span>
          <select value={checkoutForm.voucherCode} onChange={(event) => setCheckoutForm((current) => ({ ...current, voucherCode: event.target.value }))}>
            <option value="">Auto apply best voucher</option>
            {vouchers.map((voucher) => (
              <option key={voucher.id} value={voucher.code}>{voucher.code} - {voucher.title}</option>
            ))}
          </select>
        </label>
        <SummaryLine label="Subtotal" value={formatMoney(subtotal)} />
        <SummaryLine label="Shipping" value={formatMoney(shippingFee)} />
        <SummaryLine label="Discount" value={`-${formatMoney(discount)}`} />
        <SummaryLine label="Total" value={formatMoney(total)} strong />
        <div className="secure-note">
          <ShieldCheck size={18} />
          <span>Order is stored in SQL Server and stock is deducted after checkout.</span>
        </div>
        <button className="primary-action full" type="button" disabled={cart.length === 0 || isCheckingOut} onClick={onCheckout}>
          {isCheckingOut ? 'Placing Order...' : 'Checkout'}
        </button>
      </div>
    </section>
  )
}

function SummaryLine({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? 'summary-line strong' : 'summary-line'}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function SellerView({
  upload,
  setUpload,
  imagePreview,
  editingProductId,
  isUploading,
  busyAction,
  onImageChange,
  summary,
  products,
  orders,
  returns,
  loading,
  onUpload,
  onRestock,
  onHide,
  onShow,
  onDelete,
  onEdit,
  onOrderStatus,
  onReturnStatus,
}: {
  upload: {
    name: string
    category: string
    price: string
    originalPrice: string
    stock: string
    sellerName: string
    shippingLabel: string
    description: string
  }
  setUpload: React.Dispatch<React.SetStateAction<{
    name: string
    category: string
    price: string
    originalPrice: string
    stock: string
    sellerName: string
    shippingLabel: string
    description: string
  }>>
  imagePreview: string
  editingProductId: number | null
  isUploading: boolean
  busyAction: string
  onImageChange: (file: File | null) => void
  summary: SellerSummary
  products: Product[]
  orders: Order[]
  returns: ReturnRequest[]
  loading: boolean
  onUpload: () => void
  onRestock: (product: Product) => void
  onHide: (product: Product) => void
  onShow: (product: Product) => void
  onDelete: (product: Product) => void
  onEdit: (product: Product) => void
  onOrderStatus: (order: Order, status: string) => void
  onReturnStatus: (returnRequest: ReturnRequest, status: string) => void
}) {
  const pendingOrders = orders.filter((order) => order.status === 'Paid' || order.status === 'To Ship')
  const pendingReturns = returns.filter((item) => item.status === 'Requested')

  return (
    <section className="screen">
      <div className="section-title">
        <h1>Seller Centre</h1>
        <span>{summary.activeListings} active</span>
      </div>
      <div className="metric-grid">
        {loading ? (
          Array.from({ length: 4 }, (_, index) => <MetricSkeleton key={index} />)
        ) : (
          <>
            <Metric label="Revenue" value={formatMoney(summary.revenue)} />
            <Metric label="Sold" value={String(summary.totalSold)} />
            <Metric label="To Ship" value={String(summary.pendingShipments)} />
            <Metric label="Low Stock" value={String(summary.lowStock)} />
          </>
        )}
      </div>
      <div className="upload-panel">
        <div className="panel-heading">
          <Camera size={21} />
          <h2>{editingProductId ? 'Edit Product' : 'Upload Product'}</h2>
        </div>
        <label className="image-upload">
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(event) => onImageChange(event.target.files?.[0] ?? null)}
          />
          {imagePreview ? (
            <img src={imagePreview} alt="Product preview" />
          ) : (
            <span>
              <Upload size={26} />
              Choose product image
            </span>
          )}
        </label>
        <FormInput label="Product name" value={upload.name} onChange={(value) => setUpload((current) => ({ ...current, name: value }))} />
        <div className="form-grid">
          <FormInput label="Price" value={upload.price} onChange={(value) => setUpload((current) => ({ ...current, price: value }))} />
          <FormInput label="Original price" value={upload.originalPrice} onChange={(value) => setUpload((current) => ({ ...current, originalPrice: value }))} />
        </div>
        <div className="form-grid">
          <label className="field">
            <span>Category</span>
            <select value={upload.category} onChange={(event) => setUpload((current) => ({ ...current, category: event.target.value }))}>
              {categories.slice(1).map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>
          <FormInput label="Stock" value={upload.stock} onChange={(value) => setUpload((current) => ({ ...current, stock: value }))} />
        </div>
        <div className="form-grid">
          <FormInput label="Shop name" value={upload.sellerName} onChange={(value) => setUpload((current) => ({ ...current, sellerName: value }))} />
          <FormInput label="Shipping label" value={upload.shippingLabel} onChange={(value) => setUpload((current) => ({ ...current, shippingLabel: value }))} />
        </div>
        <label className="field">
          <span>Description</span>
          <textarea value={upload.description} onChange={(event) => setUpload((current) => ({ ...current, description: event.target.value }))} />
        </label>
        <button className="primary-action full" type="button" disabled={isUploading} onClick={onUpload}>
          {isUploading && <LoaderCircle className="spin" size={18} />}
          {isUploading ? 'Saving Listing...' : editingProductId ? 'Update Listing' : 'Publish Listing'}
        </button>
      </div>
      <div className="seller-products">
        {loading && Array.from({ length: 4 }, (_, index) => <RowSkeleton key={index} compact />)}
        {!loading && products.slice(0, 8).map((product) => (
          <article className="seller-row" key={product.id}>
            <img src={product.imageUrl} alt={product.name} />
            <div>
              <strong>{product.name}</strong>
              <span>{product.stock} stock | {product.sold} sold | {product.isActive === false ? 'Hidden' : 'Active'}</span>
            </div>
            <div className="seller-row-actions">
              <strong>{formatMoney(product.price)}</strong>
              <button type="button" aria-label="Edit listing" onClick={() => onEdit(product)}><Pencil size={16} /></button>
              <button type="button" aria-label="Restock listing" disabled={busyAction === `restock-${product.id}`} onClick={() => onRestock(product)}>
                {busyAction === `restock-${product.id}` ? <LoaderCircle className="spin" size={16} /> : <PackagePlus size={16} />}
              </button>
              {product.isActive === false ? (
                <button type="button" aria-label="Publish listing" disabled={busyAction === `show-${product.id}`} onClick={() => onShow(product)}>
                  {busyAction === `show-${product.id}` ? <LoaderCircle className="spin" size={16} /> : <Store size={16} />}
                </button>
              ) : (
                <button type="button" aria-label="Hide listing" disabled={busyAction === `hide-${product.id}`} onClick={() => onHide(product)}>
                  {busyAction === `hide-${product.id}` ? <LoaderCircle className="spin" size={16} /> : <EyeOff size={16} />}
                </button>
              )}
              <button type="button" aria-label="Remove listing" disabled={busyAction === `delete-${product.id}`} onClick={() => onDelete(product)}>
                {busyAction === `delete-${product.id}` ? <LoaderCircle className="spin" size={16} /> : <Trash2 size={16} />}
              </button>
            </div>
          </article>
        ))}
      </div>
      <div className="section-title">
        <h2>Fulfillment</h2>
        <span>{pendingOrders.length} pending</span>
      </div>
      <div className="order-list">
        {loading && Array.from({ length: 2 }, (_, index) => <PanelSkeleton key={index} />)}
        {!loading && pendingOrders.length === 0 && <EmptyState icon={<PackageCheck size={34} />} title="No shipments waiting" />}
        {!loading && pendingOrders.slice(0, 5).map((order) => (
          <article className="order-card" key={order.id}>
            <div>
              <strong>Order #{order.id}</strong>
              <span>{order.shippingMethod} | {order.paymentMethod}</span>
            </div>
            <p>{order.items.map((item) => `${item.quantity}x ${item.productName}`).join(', ')}</p>
            <div>
              <span>{order.address}</span>
              <button type="button" className="secondary-action compact-action" disabled={busyAction === `order-${order.id}-Shipped`} onClick={() => onOrderStatus(order, 'Shipped')}>
                {busyAction === `order-${order.id}-Shipped` && <LoaderCircle className="spin" size={16} />}
                {busyAction === `order-${order.id}-Shipped` ? 'Updating...' : 'Mark Shipped'}
              </button>
            </div>
          </article>
        ))}
      </div>
      <div className="section-title">
        <h2>Returns</h2>
        <span>{pendingReturns.length} requested</span>
      </div>
      <div className="order-list">
        {loading && <PanelSkeleton />}
        {!loading && pendingReturns.length === 0 && <EmptyState icon={<RotateCcw size={34} />} title="No return requests" />}
        {!loading && pendingReturns.slice(0, 5).map((returnRequest) => (
          <article className="order-card" key={returnRequest.id}>
            <div>
              <strong>Return #{returnRequest.id}</strong>
              <span>Order #{returnRequest.orderId}</span>
            </div>
            <p>{returnRequest.reason}</p>
            <div className="order-actions">
              <button type="button" disabled={busyAction === `return-${returnRequest.id}-Approved`} onClick={() => onReturnStatus(returnRequest, 'Approved')}>
                {busyAction === `return-${returnRequest.id}-Approved` && <LoaderCircle className="spin" size={16} />}
                Approve
              </button>
              <button type="button" disabled={busyAction === `return-${returnRequest.id}-Rejected`} onClick={() => onReturnStatus(returnRequest, 'Rejected')}>
                {busyAction === `return-${returnRequest.id}-Rejected` && <LoaderCircle className="spin" size={16} />}
                Reject
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <article className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  )
}

function MetricSkeleton() {
  return (
    <article className="metric metric-skeleton" aria-label="Loading metric">
      <span></span>
      <strong></strong>
    </article>
  )
}

function RowSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <article className={compact ? 'row-skeleton compact' : 'row-skeleton'} aria-label="Loading row">
      <span></span>
      <div>
        <strong></strong>
        <small></small>
      </div>
      <em></em>
    </article>
  )
}

function PanelSkeleton() {
  return (
    <article className="panel-skeleton" aria-label="Loading panel">
      <span></span>
      <strong></strong>
      <small></small>
    </article>
  )
}

function LineSkeleton() {
  return (
    <div className="line-skeleton" aria-label="Loading account detail">
      <span></span>
      <strong></strong>
    </div>
  )
}

function ChatSkeleton({ mine }: { mine: boolean }) {
  return (
    <article className={mine ? 'chat-bubble mine chat-skeleton' : 'chat-bubble chat-skeleton'} aria-label="Loading message">
      <span></span>
      <p></p>
    </article>
  )
}

function FormInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

function ChatView({ chat, loading, chatText, setChatText, onSend }: { chat: ChatMessage[]; loading: boolean; chatText: string; setChatText: (value: string) => void; onSend: () => void }) {
  return (
    <section className="screen chat-screen">
      <div className="section-title">
        <h1>Shop Chat</h1>
        <span>Buyer seller support</span>
      </div>
      <div className="chat-list">
        {loading && Array.from({ length: 3 }, (_, index) => <ChatSkeleton key={index} mine={index % 2 === 1} />)}
        {!loading && chat.map((message) => (
          <article className={message.sender === 'Customer' ? 'chat-bubble mine' : 'chat-bubble'} key={message.id}>
            <span>{message.sender}</span>
            <p>{message.message}</p>
          </article>
        ))}
      </div>
      <div className="chat-composer">
        <input value={chatText} onChange={(event) => setChatText(event.target.value)} placeholder="Ask about product, shipping, voucher" />
        <button type="button" onClick={onSend}><MessageCircle size={19} /></button>
      </div>
    </section>
  )
}

function ProfileView({
  vouchers,
  cartCount,
  orders,
  returns,
  loading,
  orderFilter,
  followedShops,
  wishlistCount,
  onFilter,
  onCancel,
  onReceive,
  onReview,
  onReturn,
  onWallet,
  onReturns,
}: {
  vouchers: Voucher[]
  cartCount: number
  orders: Order[]
  returns: ReturnRequest[]
  loading: boolean
  orderFilter: OrderFilter
  followedShops: string[]
  wishlistCount: number
  onFilter: (filter: OrderFilter) => void
  onCancel: (order: Order) => void
  onReceive: (order: Order) => void
  onReview: (order: Order) => void
  onReturn: (order: Order) => void
  onWallet: () => void
  onReturns: () => void
}) {
  const toPay = orders.filter((order) => order.paymentStatus !== 'Paid').length
  const toShip = orders.filter((order) => order.status === 'Paid' || order.status === 'To Ship').length
  const toReceive = orders.filter((order) => order.status === 'Shipped').length
  const visibleOrders = orders.filter((order) => {
    if (orderFilter === 'pay') return order.paymentStatus !== 'Paid'
    if (orderFilter === 'ship') return order.status === 'Paid' || order.status === 'To Ship'
    if (orderFilter === 'receive') return order.status === 'Shipped'
    if (orderFilter === 'review') return order.status === 'Delivered'
    return true
  })

  return (
    <section className="screen">
      <div className="profile-card">
        <div className="avatar">TS</div>
        <div>
          <h1>Tian Sheng</h1>
          <span>Buyer and seller account</span>
        </div>
      </div>
      <div className="order-states">
        {loading ? (
          Array.from({ length: 4 }, (_, index) => <ActionSkeleton key={index} />)
        ) : (
          <>
            <MiniAction icon={<CheckCircle2 size={21} />} label={`To Pay ${toPay}`} onClick={() => onFilter('pay')} />
            <MiniAction icon={<PackageCheck size={21} />} label={`To Ship ${toShip}`} onClick={() => onFilter('ship')} />
            <MiniAction icon={<Truck size={21} />} label={`Receive ${toReceive}`} onClick={() => onFilter('receive')} />
            <MiniAction icon={<Star size={21} />} label="Reviews" onClick={() => onFilter('review')} />
          </>
        )}
      </div>
      <div className="account-list">
        {loading ? (
          Array.from({ length: 5 }, (_, index) => <LineSkeleton key={index} />)
        ) : (
          <>
            <SummaryLine label="Cart items" value={String(cartCount)} />
            <SummaryLine label="Available vouchers" value={String(vouchers.length)} />
            <button type="button" className="account-row" onClick={onWallet}><span>Wallet</span><strong>PayNow, Card</strong></button>
            <button type="button" className="account-row" onClick={onReturns}><span>Returns and refunds</span><strong>Enabled</strong></button>
            <SummaryLine label="Wishlist" value={String(wishlistCount)} />
            <SummaryLine label="Followed shops" value={String(followedShops.length)} />
            <SummaryLine label="Return requests" value={String(returns.length)} />
          </>
        )}
      </div>
      <div className="section-title">
        <h2>Recent Orders</h2>
        <button type="button" className="link-button" onClick={() => onFilter('all')}>{visibleOrders.length} shown</button>
      </div>
      <div className="order-list">
        {loading && Array.from({ length: 2 }, (_, index) => <PanelSkeleton key={index} />)}
        {!loading && visibleOrders.length === 0 && <EmptyState icon={<ReceiptText size={34} />} title="No orders yet" />}
        {!loading && visibleOrders.slice(0, 5).map((order) => (
          <article className="order-card" key={order.id}>
            <div>
              <strong>Order #{order.id}</strong>
              <span>{order.status} | {order.paymentStatus}</span>
            </div>
            <div>
              <strong>{formatMoney(order.total)}</strong>
              <span>{order.trackingNumber || 'Tracking pending'}</span>
            </div>
            <p>{order.items.map((item) => `${item.quantity}x ${item.productName}`).join(', ')}</p>
            <div className="order-actions">
              {(order.status === 'Paid' || order.status === 'To Ship') && (
                <button type="button" onClick={() => onCancel(order)}>Cancel</button>
              )}
              {order.status === 'Shipped' && (
                <button type="button" onClick={() => onReceive(order)}>Received</button>
              )}
              {order.status === 'Delivered' && (
                <>
                  <button type="button" onClick={() => onReview(order)}>Review</button>
                  <button type="button" onClick={() => onReturn(order)}>Return</button>
                </>
              )}
            </div>
          </article>
        ))}
      </div>
      <div className="section-title">
        <h2>Returns</h2>
        <span>{returns.length} total</span>
      </div>
      <div className="order-list">
        {loading && <PanelSkeleton />}
        {!loading && returns.length === 0 && <EmptyState icon={<RotateCcw size={34} />} title="No returns yet" />}
        {!loading && returns.slice(0, 3).map((returnRequest) => (
          <article className="order-card" key={returnRequest.id}>
            <div>
              <strong>Return #{returnRequest.id}</strong>
              <span>{returnRequest.status}</span>
            </div>
            <p>{returnRequest.reason}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

function EmptyState({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="empty-state">
      {icon}
      <strong>{title}</strong>
    </div>
  )
}

export default App
