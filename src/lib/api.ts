export interface ApiUser {
  _id: string
  id: string
  name: string
  email: string
  profileImage: string
  phone: string
  role: 'user' | 'organizer' | 'admin'
  isActive: boolean
  createdAt?: string
}

export interface ApiEvent {
  _id: string
  title: string
  description: string
  category: string
  coverImage: string
  organizer: string | { _id: string; name: string; email?: string; profileImage?: string }
  venue: string
  city: string
  address?: string
  eventDate: string
  startTime: string
  endTime?: string
  ticketPrice: number
  totalSeats: number
  availableSeats: number
  soldSeats?: number
  ticketsSold?: number
  revenue?: number
  tags?: string[]
  status: 'draft' | 'published' | 'cancelled' | 'completed'
  averageRating: number
  totalReviews: number
  createdAt?: string
}

export interface ApiBooking {
  _id: string
  bookingId: string
  user: string | { _id: string; name: string; email: string; phone?: string }
  event: ApiEvent | null
  ticketTier: 'General admission' | 'VIP'
  quantity: number
  originalAmount: number
  discountAmount: number
  totalAmount: number
  couponCode: string | null
  ticketCode: string
  bookingStatus: 'confirmed' | 'cancelled'
  paymentStatus: 'demo' | 'refunded'
  bookingDate: string
}

export interface ApiReview {
  _id: string
  user: { _id: string; name: string; profileImage?: string }
  event: string
  rating: number
  comment: string
  createdAt: string
}

export interface ApiCoupon {
  _id: string
  code: string
  discountType: 'percentage' | 'fixed'
  discountValue: number
  maxDiscount: number | null
  minimumAmount: number
  usageLimit: number
  usedCount: number
  expiryDate: string
  isActive: boolean
  applicableEvent: { _id: string; title: string } | string | null
}

function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '')
  if (!configured) return '/api'

  if (typeof window !== 'undefined') {
    const pageHost = window.location.hostname
    const isPageLocal = pageHost === 'localhost' || pageHost === '127.0.0.1'
    try {
      const parsed = new URL(configured, window.location.origin)
      const isTargetLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'

      // On remote/hosted domains (e.g., Cloud Run / AI Studio preview), a localhost VITE_API_URL
      // is unreachable from the user's browser and blocked as mixed content; use same-origin /api.
      if (!isPageLocal && isTargetLocal) {
        return '/api'
      }

      // When running the unified local full-stack server on port 3000, use same-origin /api.
      if (isPageLocal && window.location.port === '3000' && isTargetLocal && parsed.port !== '3000') {
        return '/api'
      }
    } catch {
      return '/api'
    }
  }

  return configured
}

export const API_BASE_URL = resolveApiBaseUrl()
const ASSET_BASE_URL = API_BASE_URL !== '/api' ? API_BASE_URL.replace(/\/api$/i, '') : ''

export function resolveAssetUrl(src?: string | null): string {
  if (!src) return '/sunset.png'
  if (/^https?:\/\//i.test(src)) return src
  if (src.startsWith('/uploads/') && ASSET_BASE_URL) {
    return `${ASSET_BASE_URL}${src}`
  }
  return src
}

function buildApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path
  if (path.startsWith('/api')) {
    return `${API_BASE_URL}${path.slice(4)}`
  }
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

// Keep JWT in JS memory only (never localStorage/sessionStorage); HttpOnly cookie handles reload persistence
let authToken: string | null = null

export function setMemoryToken(token: string | null) {
  authToken = token
}

export function getMemoryToken() {
  return authToken
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {})
  headers.set('X-Requested-With', 'Eventify-Client')

  if (authToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${authToken}`)
  }

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const res = await fetch(buildApiUrl(path), {
    ...options,
    headers,
    credentials: 'include',
  })

  const payload = await res.json().catch(() => ({
    success: false,
    message: 'Unexpected server response.',
  }))

  if (
    res.status === 401 &&
    authToken &&
    !path.startsWith('/api/auth/login') &&
    !path.startsWith('/api/auth/register') &&
    !path.startsWith('/api/auth/me')
  ) {
    authToken = null
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('eventify:auth-expired'))
    }
  }

  if (!res.ok || payload.success === false) {
    throw new Error(payload.message || `Request failed with status ${res.status}`)
  }

  return payload.data as T
}

export const api = {
  auth: {
    register: (body: { name: string; email: string; password: string; phone?: string }) =>
      request<{ user: ApiUser; token: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    login: (body: { email: string; password: string }) =>
      request<{ user: ApiUser; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    logout: () =>
      request<null>('/api/auth/logout', { method: 'POST' }),
    me: () =>
      request<{ user: ApiUser }>('/api/auth/me'),
    updateProfile: (formData: FormData) =>
      request<{ user: ApiUser }>('/api/auth/update-profile', {
        method: 'PUT',
        body: formData,
      }),
    changePassword: (body: { currentPassword: string; newPassword: string }) =>
      request<null>('/api/auth/change-password', {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    forgotPassword: (email: string) =>
      request<{ resetRequested: boolean; expiresInMinutes: number }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),
    resetPassword: (body: { token: string; newPassword: string }) =>
      request<null>(`/api/auth/reset-password/${encodeURIComponent(body.token.trim())}`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: body.newPassword }),
      }),
  },

  users: {
    dashboard: () =>
      request<{
        stats: { upcomingEvents: number; totalBookings: number; confirmedBookings: number; favoriteCount: number }
        recentBookings: ApiBooking[]
        upcomingBookings: ApiBooking[]
        profile: ApiUser
      }>('/api/users/dashboard'),
    profile: () =>
      request<{ user: ApiUser; stats: { totalBookings: number; upcomingEvents: number; favoriteCount: number } }>(
        '/api/users/profile'
      ),
    updateProfile: (formData: FormData) =>
      request<{ user: ApiUser }>('/api/users/profile', {
        method: 'PUT',
        body: formData,
      }),
    changePassword: (body: { currentPassword: string; newPassword: string }) =>
      request<null>('/api/users/change-password', {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
  },

  events: {
    list: (params: Record<string, string | number | undefined> = {}) => {
      const sp = new URLSearchParams()
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '') sp.set(k, String(v))
      }
      const qs = sp.toString()
      return request<{
        events: ApiEvent[]
        pagination: {
          currentPage: number
          totalPages: number
          totalEvents: number
          hasNextPage: boolean
          hasPreviousPage: boolean
          total: number
          page: number
          limit: number
        }
      }>(`/api/events${qs ? `?${qs}` : ''}`)
    },
    featured: () =>
      request<{ events: ApiEvent[] }>('/api/events/featured'),
    categories: () =>
      request<{ categories: { name: string; count: number }[] }>('/api/events/categories'),
    getById: (id: string) =>
      request<{
        event: ApiEvent
        isFavorited: boolean
        canReview: boolean
        userReview: ApiReview | null
      }>(`/api/events/${encodeURIComponent(id)}`),
    myEvents: (params: Record<string, string | number | undefined> = {}) => {
      const sp = new URLSearchParams()
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '') sp.set(k, String(v))
      }
      const qs = sp.toString()
      return request<{
        events: ApiEvent[]
        pagination: {
          currentPage: number
          totalPages: number
          totalEvents: number
          hasNextPage: boolean
          hasPreviousPage: boolean
          total: number
          page: number
          limit: number
        }
      }>(`/api/events/organizer/my-events${qs ? `?${qs}` : ''}`)
    },
    create: (formData: FormData) =>
      request<{ event: ApiEvent }>('/api/events', {
        method: 'POST',
        body: formData,
      }),
    update: (id: string, formData: FormData) =>
      request<{ event: ApiEvent }>(`/api/events/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: formData,
      }),
    remove: (id: string) =>
      request<null>(`/api/events/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    publish: (id: string) =>
      request<{ event: ApiEvent }>(`/api/events/${encodeURIComponent(id)}/publish`, {
        method: 'PATCH',
      }),
    unpublish: (id: string) =>
      request<{ event: ApiEvent }>(`/api/events/${encodeURIComponent(id)}/unpublish`, {
        method: 'PATCH',
      }),
  },

  bookings: {
    create: (body: { eventId: string; quantity: number; ticketTier: 'General admission' | 'VIP'; couponCode?: string }) =>
      request<{ booking: ApiBooking; availableSeats: number }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    myBookings: () =>
      request<{ bookings: ApiBooking[] }>('/api/bookings/my-bookings'),
    getById: (id: string) =>
      request<{ booking: ApiBooking }>(`/api/bookings/${encodeURIComponent(id)}`),
    cancel: (id: string) =>
      request<{ booking: ApiBooking }>(`/api/bookings/${encodeURIComponent(id)}/cancel`, {
        method: 'PATCH',
      }),
    organizerAll: (status?: 'confirmed' | 'cancelled') =>
      request<{
        bookings: ApiBooking[]
        summary: {
          totalBookings: number
          confirmedBookings: number
          cancelledBookings: number
          totalTicketsSold: number
          totalRevenue: number
        }
      }>(`/api/bookings/organizer/all${status ? `?status=${encodeURIComponent(status)}` : ''}`),
    verifyTicket: (ticketCode: string) =>
      request<{ valid: boolean; booking: ApiBooking }>(
        `/api/bookings/ticket/${encodeURIComponent(ticketCode.trim())}`
      ),
  },

  favorites: {
    list: () =>
      request<{ favorites: ApiEvent[]; eventIds: string[] }>('/api/favorites'),
    add: (eventId: string) =>
      request<{ favorited: boolean }>(`/api/favorites/${encodeURIComponent(eventId)}`, {
        method: 'POST',
      }),
    remove: (eventId: string) =>
      request<{ favorited: boolean }>(`/api/favorites/${encodeURIComponent(eventId)}`, {
        method: 'DELETE',
      }),
  },

  reviews: {
    list: (eventId: string) =>
      request<{ reviews: ApiReview[]; summary: { averageRating: number; totalReviews: number } }>(
        `/api/reviews/${encodeURIComponent(eventId)}`
      ),
    create: (eventId: string, body: { rating: number; comment: string }) =>
      request<{ review: ApiReview; summary: { averageRating: number; totalReviews: number } }>(
        `/api/reviews/${encodeURIComponent(eventId)}`,
        {
          method: 'POST',
          body: JSON.stringify(body),
        }
      ),
    update: (reviewId: string, body: { rating: number; comment: string }) =>
      request<{ review: ApiReview; summary: { averageRating: number; totalReviews: number } }>(
        `/api/reviews/${encodeURIComponent(reviewId)}`,
        {
          method: 'PUT',
          body: JSON.stringify(body),
        }
      ),
    remove: (reviewId: string) =>
      request<{ summary: { averageRating: number; totalReviews: number } }>(
        `/api/reviews/${encodeURIComponent(reviewId)}`,
        {
          method: 'DELETE',
        }
      ),
  },

  coupons: {
    validate: (body: { code: string; eventId: string; quantity: number; ticketTier: 'General admission' | 'VIP' }) =>
      request<{
        valid: boolean
        coupon: { code: string; discountType: string; discountValue: number }
        originalAmount: number
        discountAmount: number
        totalAmount: number
      }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    listOrganizer: () =>
      request<{ coupons: ApiCoupon[] }>('/api/organizer/coupons'),
    createOrganizer: (body: {
      code: string
      discountType: 'percentage' | 'fixed'
      discountValue: number
      maxDiscount?: number | null
      minimumAmount?: number
      usageLimit: number
      expiryDate: string
      applicableEvent?: string
    }) =>
      request<{ coupon: ApiCoupon }>('/api/organizer/coupons', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    updateOrganizer: (id: string, body: Partial<{ isActive: boolean; usageLimit: number; discountValue: number }>) =>
      request<{ coupon: ApiCoupon }>(`/api/organizer/coupons/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    deleteOrganizer: (id: string) =>
      request<null>(`/api/organizer/coupons/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    listAdmin: () =>
      request<{ coupons: ApiCoupon[] }>('/api/coupons'),
    createAdmin: (body: {
      code: string
      discountType: 'percentage' | 'fixed'
      discountValue: number
      maxDiscount?: number | null
      minimumOrderAmount?: number
      usageLimit: number
      expiryDate: string
      applicableEvent?: string
    }) =>
      request<{ coupon: ApiCoupon }>('/api/coupons', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    updateAdmin: (id: string, body: Partial<{ isActive: boolean; usageLimit: number; discountValue: number }>) =>
      request<{ coupon: ApiCoupon }>(`/api/coupons/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    deleteAdmin: (id: string) =>
      request<null>(`/api/coupons/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
  },

  dashboard: {
    user: () =>
      request<{
        stats: {
          upcomingEvents: number
          pastEvents: number
          totalBookings: number
          confirmedBookings: number
          cancelledBookings: number
          favoriteCount: number
        }
        bookingStatusSummary: { confirmed: number; cancelled: number }
        recentBookings: ApiBooking[]
        upcomingBookings: ApiBooking[]
        pastBookings: ApiBooking[]
        favoriteEvents: ApiEvent[]
        profile: ApiUser
      }>('/api/dashboard/user'),
    organizer: () =>
      request<{
        stats: {
          totalEvents: number
          publishedEvents: number
          draftEvents: number
          totalTicketsSold: number
          totalAttendees: number
          confirmedBookings: number
          totalRevenue: number
          upcomingEventsCount: number
        }
        upcomingEvents: ApiEvent[]
        recentBookings: ApiBooking[]
        eventWiseSales: { eventId: string; event: string; tickets: number; revenue: number }[]
      }>('/api/dashboard/organizer'),
  },

  organizer: {
    dashboard: () =>
      request<{
        stats: {
          totalEvents: number
          publishedEvents: number
          totalTicketsSold: number
          totalAttendees: number
          confirmedBookings: number
          totalRevenue: number
          upcomingEventsCount: number
        }
        upcomingEvents: ApiEvent[]
        recentBookings: ApiBooking[]
        eventWiseSales: { eventId: string; event: string; tickets: number; revenue: number }[]
      }>('/api/organizer/dashboard'),
    analytics: () =>
      request<{
        monthlyRevenue: { month: string; revenue: number; ticketsSold: number; bookings: number }[]
        eventWiseSales: { eventId: string; event: string; ticketsSold: number; revenue: number }[]
      }>('/api/organizer/analytics'),
    listEvents: () =>
      request<{ events: ApiEvent[] }>('/api/organizer/events'),
    getEvent: (id: string) =>
      request<{ event: ApiEvent }>(`/api/organizer/events/${encodeURIComponent(id)}`),
    createEvent: (formData: FormData) =>
      request<{ event: ApiEvent }>('/api/organizer/events', {
        method: 'POST',
        body: formData,
      }),
    updateEvent: (id: string, formData: FormData) =>
      request<{ event: ApiEvent }>(`/api/organizer/events/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: formData,
      }),
    deleteEvent: (id: string) =>
      request<null>(`/api/organizer/events/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    getAttendees: (id: string) =>
      request<{ event: ApiEvent; attendees: ApiBooking[] }>(
        `/api/organizer/events/${encodeURIComponent(id)}/attendees`
      ),
  },

  admin: {
    bootstrapStatus: () =>
      request<{ needsBootstrap: boolean; hasAdmin: boolean; envConfigured: boolean }>(
        '/api/admin/bootstrap-status'
      ),
    bootstrap: (body: { name: string; email: string; password: string }) =>
      request<{ user: ApiUser; token: string }>('/api/admin/bootstrap', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    dashboard: () =>
      request<{
        stats: {
          totalUsers: number
          organizers: number
          totalEvents: number
          publishedEvents: number
          draftEvents: number
          totalBookings: number
          confirmedBookings: number
          cancelledBookings: number
          totalTicketsSold: number
          totalRevenue: number
          totalCoupons: number
          activeCoupons: number
        }
        organizers: ApiUser[]
        recentBookings: ApiBooking[]
      }>('/api/admin/dashboard'),
    stats: () =>
      request<{
        stats: {
          totalUsers: number
          organizers: number
          totalEvents: number
          publishedEvents: number
          totalBookings: number
          confirmedBookings: number
          cancelledBookings: number
          totalTicketsSold: number
          totalRevenue: number
        }
      }>('/api/admin/stats'),
    users: () =>
      request<{ users: ApiUser[] }>('/api/admin/users'),
    toggleUserStatus: (id: string, isActive?: boolean) =>
      request<{ user: ApiUser }>(`/api/admin/users/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify(isActive === undefined ? {} : { isActive }),
      }),
    events: () =>
      request<{ events: ApiEvent[] }>('/api/admin/events'),
    deleteEvent: (id: string) =>
      request<null>(`/api/admin/events/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      }),
    bookings: () =>
      request<{ bookings: ApiBooking[] }>('/api/admin/bookings'),
  },
}
