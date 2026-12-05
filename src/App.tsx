import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Code2,
  Heart,
  LogOut,
  MapPin,
  Music2,
  PartyPopper,
  Search,
  Shield,
  Star,
  Tag,
  Ticket,
  Trash2,
  Trophy,
  Utensils,
  WandSparkles,
} from 'lucide-react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import {
  api,
  resolveAssetUrl,
  setMemoryToken,
  type ApiBooking,
  type ApiCoupon,
  type ApiEvent,
  type ApiReview,
  type ApiUser,
} from './lib/api'

const categories = ['Concerts', 'Technology', 'Sports', 'Food', 'Workshops', 'Festivals']
const icons = [Music2, Code2, Trophy, Utensils, WandSparkles, PartyPopper]
const colors = ['#f5dcd0', '#e8e1f3', '#dce8dc', '#f5e9c9', '#eedce2', '#e9c9c7']

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
}).format

const day = (dateStr: string) => {
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', weekday: 'short' })
}

const toInputDate = (dateStr?: string) => {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const isUpcomingDate = (dateStr: string) => {
  const d = new Date(dateStr)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return d >= today
}

const btn =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#a94d35] px-5 py-2 text-sm font-bold text-[#fff5ed] transition hover:bg-[#873d2a] disabled:opacity-60'
const soft =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#d9c6bd] bg-[#fbf3ed] px-4 py-2 text-sm font-bold hover:bg-[#f5dcd0] disabled:opacity-60'
const field = 'min-h-11 w-full rounded-xl border border-[#dac8bf] bg-[#fff8f0] px-3 py-2 text-sm'
const panel = 'rounded-[22px] border border-[#ead8cb] bg-[#fff7ef] p-5 shadow-[0_6px_24px_#51332508]'
const wrap = 'mx-auto w-full max-w-[1280px] px-5 sm:px-8'

function Img({ src, alt, className = '' }: { src: string; alt: string; className?: string }) {
  return (
    <img
      src={resolveAssetUrl(src)}
      alt={alt}
      className={className}
      onError={(e) => {
        if (!e.currentTarget.src.endsWith('/sunset.png')) e.currentTarget.src = '/sunset.png'
        else e.currentTarget.style.visibility = 'hidden'
      }}
    />
  )
}

function Logo() {
  return (
    <Link to="/" className="inline-flex min-h-11 items-center gap-2 text-2xl font-extrabold tracking-tight">
      <span className="grid size-9 rotate-[-8deg] place-items-center rounded-xl bg-[#edaa92]">
        <Ticket size={21} />
      </span>
      Eventify<span className="-ml-2 text-[#a94d35]">.</span>
    </Link>
  )
}

function Heading({ tag, title, copy }: { tag?: string; title: string; copy?: string }) {
  return (
    <div>
      {tag && <p className="mb-2 text-sm font-extrabold uppercase tracking-[.16em] text-[#91472f]">{tag}</p>}
      <h2 className="font-display text-4xl leading-tight sm:text-5xl">{title}</h2>
      {copy && <p className="mt-2 text-[#69554d]">{copy}</p>}
    </div>
  )
}

function Input({
  name,
  title,
  type = 'text',
  value,
  min,
  minLength,
  required = true,
  placeholder,
}: {
  name: string
  title: string
  type?: string
  value?: string | number
  min?: number
  minLength?: number
  required?: boolean
  placeholder?: string
}) {
  return (
    <label className="block text-sm font-bold">
      {title}
      <input
        required={required}
        name={name}
        type={type}
        defaultValue={value}
        min={min}
        minLength={minLength}
        placeholder={placeholder}
        className={`${field} mt-1 font-normal`}
      />
    </label>
  )
}

function Eventify() {
  const [user, setUser] = useState<ApiUser | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [homeEvents, setHomeEvents] = useState<ApiEvent[]>([])
  const [featuredEvents, setFeaturedEvents] = useState<ApiEvent[]>([])
  const [favoriteIds, setFavoriteIds] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [city, setCity] = useState('')
  const [category, setCategory] = useState('')
  const [subscribed, setSubscribed] = useState(false)
  const [globalNotice, setGlobalNotice] = useState('')

  const nav = useNavigate()
  const loc = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
    setGlobalNotice('')
  }, [loc.pathname])

  const loadHomeData = useCallback(async () => {
    try {
      const [allRes, featRes] = await Promise.all([
        api.events.list({ limit: 6, sort: 'date' }),
        api.events.featured(),
      ])
      setHomeEvents(allRes.events)
      setFeaturedEvents(featRes.events)
    } catch {
      // Keep UI resilient if API is still warming up
    }
  }, [])

  const loadFavorites = useCallback(async () => {
    try {
      const res = await api.favorites.list()
      setFavoriteIds(res.eventIds)
    } catch {
      setFavoriteIds([])
    }
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const res = await api.auth.me()
        if (active) setUser(res.user)
      } catch {
        if (active) setUser(null)
      } finally {
        if (active) setAuthReady(true)
      }
    })()
    loadHomeData()
    return () => {
      active = false
    }
  }, [loadHomeData])

  useEffect(() => {
    if (user) {
      loadFavorites()
    } else {
      setFavoriteIds([])
    }
  }, [user, loadFavorites])

  useEffect(() => {
    const onExpired = () => {
      setMemoryToken(null)
      setUser(null)
      setFavoriteIds([])
      setGlobalNotice('Your session expired. Please log in again to continue.')
      nav('/login')
    }
    window.addEventListener('eventify:auth-expired', onExpired)
    return () => window.removeEventListener('eventify:auth-expired', onExpired)
  }, [nav])

  const handleLogout = async () => {
    try {
      await api.auth.logout()
    } catch {
      // Clear local session regardless
    }
    setMemoryToken(null)
    setUser(null)
    setFavoriteIds([])
    nav('/')
  }

  const toggleFavorite = async (eventId: string) => {
    if (!user) {
      setGlobalNotice('Please log in to save events to your favourites.')
      nav('/login')
      return
    }
    const currentlyFav = favoriteIds.includes(eventId)
    setFavoriteIds((prev) =>
      currentlyFav ? prev.filter((id) => id !== eventId) : [...prev, eventId]
    )
    try {
      if (currentlyFav) {
        await api.favorites.remove(eventId)
      } else {
        await api.favorites.add(eventId)
      }
    } catch {
      setFavoriteIds((prev) =>
        currentlyFav ? [...prev, eventId] : prev.filter((id) => id !== eventId)
      )
    }
  }

  const explore = (cat = '', place = '') => {
    setCategory(cat)
    setCity(place)
    setQuery('')
    nav('/explore')
  }

  const cards = (items: ApiEvent[]) =>
    items.length ? (
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((e) => (
          <article
            key={e._id}
            className="group relative overflow-hidden rounded-[20px] border border-[#ead8cb] bg-[#fff7ef] shadow-sm transition hover:-translate-y-1"
          >
            <Link to={`/event/${e._id}`} className="block">
              <div className="relative aspect-[1.85] overflow-hidden bg-[#e9c9c7]">
                <Img src={e.coverImage} alt={e.title} className="size-full object-cover" />
                <span className="absolute left-3 top-3 rounded-full bg-[#fff3e9] px-3 py-1 text-xs font-bold">
                  {e.category}
                </span>
              </div>
              <div className="space-y-2 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-sm font-semibold text-[#91472f]">
                    <CalendarDays size={15} />
                    {day(e.eventDate)}
                  </p>
                  {e.totalReviews > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#91472f]">
                      <Star size={13} fill="#a94d35" />
                      {e.averageRating.toFixed(1)} ({e.totalReviews})
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-extrabold">{e.title}</h3>
                <p className="flex items-center gap-2 text-sm">
                  <MapPin size={15} />
                  {e.venue}, {e.city}
                </p>
                <div className="mt-3 flex items-center justify-between border-t border-[#ead8cb] pt-3 text-sm">
                  <span>
                    From <b className="text-base">{inr(e.ticketPrice)}</b> · {e.availableSeats} left
                  </span>
                  <ArrowUpRight size={18} />
                </div>
              </div>
            </Link>
            <button
              type="button"
              aria-label={`Favourite ${e.title}`}
              aria-pressed={favoriteIds.includes(e._id)}
              onClick={() => toggleFavorite(e._id)}
              className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-[#fff2e9]"
            >
              <Heart size={19} fill={favoriteIds.includes(e._id) ? '#a94d35' : 'none'} />
            </button>
          </article>
        ))}
      </div>
    ) : (
      <p className={panel}>No events to show here yet.</p>
    )

  const searchBar = (hero = false, onSearchSubmit?: () => void) => (
    <form
      className={
        hero
          ? 'mt-8 grid max-w-[620px] gap-2 rounded-2xl border border-[#ead3c6] bg-[#fff6ed] p-2 shadow-lg sm:grid-cols-[1fr_1fr_auto]'
          : 'grid gap-3 sm:grid-cols-3'
      }
      onSubmit={(e) => {
        e.preventDefault()
        if (hero) {
          setCategory('')
          nav('/explore')
        } else {
          onSearchSubmit?.()
        }
      }}
    >
      <label className="flex min-w-0 items-center gap-2 px-2">
        <Search size={18} className="shrink-0" />
        <input
          aria-label="Search events"
          placeholder="What are you looking for?"
          className="min-h-11 w-full min-w-0 text-sm"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <label className="flex min-w-0 items-center gap-2 px-2">
        <MapPin size={18} className="shrink-0" />
        <input
          aria-label="Location"
          placeholder="City or location"
          className="min-h-11 w-full min-w-0 text-sm"
          value={city}
          onChange={(e) => setCity(e.target.value)}
        />
      </label>
      <button className={btn}>
        {hero ? 'Explore Events' : 'Search'} <ArrowRight size={16} />
      </button>
    </form>
  )

  const shell = (title: string, body: ReactNode, mode: 'user' | 'org' | 'admin' = 'user') => {
    const links: [string, string][] =
      mode === 'org'
        ? [
            ['Overview', '/organizer'],
            ['Manage events', '/manage'],
            ['Create event', '/create'],
            ['Coupons', '/coupons'],
            ['Personal dashboard', '/dashboard'],
          ]
        : mode === 'admin'
          ? [
              ['Admin console', '/admin'],
              ['Organizer studio', '/organizer'],
              ['Personal dashboard', '/dashboard'],
            ]
          : [
              ['Overview', '/dashboard'],
              ['My bookings', '/bookings'],
              ['Favourites', '/favourites'],
              ['Profile', '/profile'],
              ...(user?.role === 'organizer' || user?.role === 'admin'
                ? ([['Organizer studio', '/organizer']] as [string, string][])
                : []),
              ...(user?.role === 'admin' ? ([['Admin console', '/admin']] as [string, string][]) : []),
            ]

    return (
      <div className={`${wrap} grid gap-7 py-10 md:grid-cols-[210px_minmax(0,1fr)]`}>
        <aside className={`${panel} h-fit`}>
          <p className="mb-3 text-sm font-bold uppercase tracking-wider">
            {mode === 'org' ? 'Organizer studio' : mode === 'admin' ? 'Administration' : 'Your workspace'}
          </p>
          <nav className="grid gap-1">
            {links.map(([label, path]) => (
              <Link
                key={path}
                to={path}
                aria-current={loc.pathname === path ? 'page' : undefined}
                className={`flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold ${
                  loc.pathname === path ? 'bg-[#eedce2]' : 'hover:bg-[#f5dcd0]'
                }`}
              >
                {label}
              </Link>
            ))}
          </nav>
        </aside>
        <section className="min-w-0 space-y-6">
          <Heading title={title} />
          {body}
        </section>
      </div>
    )
  }

  const stats = (items: [string, string | number][]) => (
    <div className="grid gap-3 sm:grid-cols-3">
      {items.map(([label, value], i) => (
        <div key={label} className={panel} style={{ background: colors[(i + 1) % colors.length] }}>
          <p className="text-sm font-semibold">{label}</p>
          <p className="mt-2 font-display text-4xl">{value}</p>
        </div>
      ))}
    </div>
  )

  const authGate = (message: string) => (
    <div className={`${panel} space-y-4`}>
      <p className="text-base font-semibold">{message}</p>
      <div className="flex flex-wrap gap-2">
        <Link className={btn} to="/login">
          Log in
        </Link>
        <Link className={soft} to="/signup">
          Create an account
        </Link>
      </div>
    </div>
  )

  const landing = (
    <>
      <section className="overflow-hidden bg-[linear-gradient(115deg,#f8ede0_8%,#f4d8cb_55%,#e8e1f3)]">
        <div className={`${wrap} grid items-center gap-8 py-12 lg:grid-cols-[1.03fr_1fr] lg:py-16`}>
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#dfb9ab] bg-[#fae8df] px-3 py-2 text-xs font-extrabold tracking-[.16em] text-[#91472f]">
              <WandSparkles size={15} /> THE GOOD STUFF IS OUT THERE
            </span>
            <h1 className="mt-5 font-display text-[clamp(3.15rem,5.6vw,5.7rem)] leading-[.96] tracking-[-.055em]">
              Discover Amazing
              <br className="hidden sm:block" /> Events <em className="font-normal text-[#a34e38]">Near You.</em>
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-[#69554d]">
              From unforgettable concerts to inspiring workshops, find experiences worth stepping out for.
            </p>
            {searchBar(true)}
            <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
              <b className="mr-1">Popular:</b>
              {['Concerts', 'Workshops', 'Festivals'].map((c) => (
                <button
                  key={c}
                  onClick={() => explore(c)}
                  className="min-h-11 rounded-full border border-[#ddbbaf] px-3 hover:bg-[#fff2e8]"
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div className="relative min-h-[300px] overflow-hidden rounded-[26px] bg-[#e9c9c7] shadow-xl lg:h-[420px]">
            <Img
              src="/sunset.png"
              alt="Festival crowd watching a sunset performance"
              className="absolute size-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#2e1c17] to-transparent p-6 pt-20 text-[#fff4eb]">
              <p className="text-xs font-extrabold uppercase tracking-[.19em]">The Eventify edit</p>
              <p className="mt-1 font-display text-3xl">Good nights. Great memories.</p>
            </div>
          </div>
        </div>
      </section>

      <section className={`${wrap} py-10`}>
        <Heading tag="Find your thing" title="Explore by category" />
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map((c, i) => {
            const Icon = icons[i]
            return (
              <button
                key={c}
                onClick={() => explore(c)}
                style={{ background: colors[i] }}
                className="flex min-h-24 flex-col items-start justify-center gap-2 rounded-2xl px-4 text-left text-sm font-extrabold transition hover:-translate-y-1"
              >
                <Icon size={23} />
                {c}
              </button>
            )
          })}
        </div>
      </section>

      <section className={`${wrap} pb-12`}>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <Heading tag="On everyone’s radar" title="Trending events" />
          <button onClick={() => explore()} className={soft}>
            View all events <ArrowRight size={16} />
          </button>
        </div>
        {cards(homeEvents.slice(0, 3))}
      </section>

      <section className="bg-[#eedce2] py-10">
        <div className={wrap}>
          <Heading tag="The Eventify edit" title="Featured experiences" />
          <div className="mt-5">
            {cards((featuredEvents.length ? featuredEvents : homeEvents).slice(3, 6).length
              ? (featuredEvents.length ? featuredEvents : homeEvents).slice(3, 6)
              : featuredEvents.slice(0, 3))}
          </div>
        </div>
      </section>

      <section className={`${wrap} py-10`}>
        <Heading title="Popular destinations" />
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {['Los Angeles', 'San Francisco', 'New York', 'Austin'].map((c, i) => (
            <button
              key={c}
              onClick={() => explore('', c)}
              style={{ background: colors[i] }}
              className="flex min-h-20 items-center justify-between rounded-2xl p-4 font-bold"
            >
              <span className="flex items-center gap-2">
                <MapPin size={18} />
                {c}
              </span>
              <ArrowUpRight size={18} />
            </button>
          ))}
        </div>
      </section>

      <section className={`${wrap} pb-12`}>
        <div className="rounded-[24px] bg-[#e8e1f3] p-7 sm:p-10">
          <Heading title="Good plans in your inbox." copy="Get a first look at new events and weekend picks." />
          <form
            className="mt-4 flex max-w-lg flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              setSubscribed(true)
            }}
          >
            <input
              className={`${field} flex-1`}
              required
              type="email"
              aria-label="Newsletter email"
              placeholder="Your email address"
            />
            <button className={btn}>Subscribe</button>
          </form>
          {subscribed && (
            <p role="status" className="mt-3 text-sm">
              Thanks! Your signup was noted in this demo. No emails will be sent.
            </p>
          )}
        </div>
      </section>
    </>
  )

  function ExplorePage() {
    const [items, setItems] = useState<ApiEvent[]>([])
    const [loading, setLoading] = useState(true)
    const [sort, setSort] = useState('date')
    const [dateFilter, setDateFilter] = useState('')
    const [minPrice, setMinPrice] = useState('')
    const [maxPrice, setMaxPrice] = useState('')
    const [page, setPage] = useState(1)
    const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 9, totalPages: 1 })

    const fetchEvents = useCallback(async () => {
      setLoading(true)
      try {
        const res = await api.events.list({
          search: query.trim() || undefined,
          city: city.trim() || undefined,
          category: category || undefined,
          date: dateFilter || undefined,
          minPrice: minPrice || undefined,
          maxPrice: maxPrice || undefined,
          sort,
          page,
          limit: 9,
        })
        setItems(res.events)
        setPagination(res.pagination)
      } catch {
        setItems([])
      } finally {
        setLoading(false)
      }
    }, [dateFilter, maxPrice, minPrice, page, sort])

    useEffect(() => {
      fetchEvents()
    }, [fetchEvents, category])

    return (
      <div className={`${wrap} space-y-6 py-10`}>
        <Heading tag="Make a plan" title="Explore events" copy="Find something worth looking forward to." />
        <div className={`${panel} space-y-4`}>
          {searchBar(false, () => {
            setPage(1)
            fetchEvents()
          })}
          <div className="flex flex-wrap gap-2">
            {['', ...categories].map((c) => (
              <button
                key={c}
                aria-pressed={category === c}
                className={category === c ? btn : soft}
                onClick={() => {
                  setCategory(c)
                  setPage(1)
                }}
              >
                {c || 'All events'}
              </button>
            ))}
          </div>
          <div className="grid gap-3 border-t border-[#ead8cb] pt-3 sm:grid-cols-4">
            <label className="text-xs font-bold">
              Date
              <input
                type="date"
                className={`${field} mt-1 font-normal`}
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value)
                  setPage(1)
                }}
              />
            </label>
            <label className="text-xs font-bold">
              Min price (INR)
              <input
                type="number"
                min={0}
                placeholder="0"
                className={`${field} mt-1 font-normal`}
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value)
                  setPage(1)
                }}
              />
            </label>
            <label className="text-xs font-bold">
              Max price (INR)
              <input
                type="number"
                min={0}
                placeholder="Any"
                className={`${field} mt-1 font-normal`}
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value)
                  setPage(1)
                }}
              />
            </label>
            <div className="flex items-end">
              <button
                type="button"
                className={`${soft} w-full`}
                onClick={() => {
                  setQuery('')
                  setCity('')
                  setCategory('')
                  setDateFilter('')
                  setMinPrice('')
                  setMaxPrice('')
                  setPage(1)
                }}
              >
                Reset filters
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-sm font-semibold">
            {loading ? 'Loading events…' : `${pagination.total} events`}
          </p>
          <label className="flex items-center gap-2 text-sm">
            Sort by
            <select
              className={field}
              value={sort}
              onChange={(e) => {
                setSort(e.target.value)
                setPage(1)
              }}
            >
              <option value="date">Upcoming date</option>
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to high</option>
              <option value="price_desc">Price: High to low</option>
              <option value="popularity">Popularity</option>
            </select>
          </label>
        </div>

        {loading ? <p className={panel}>Loading published events…</p> : cards(items)}

        {pagination.totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              className={soft}
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span className="text-sm font-bold">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              className={soft}
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        )}
      </div>
    )
  }

  function Details() {
    const { id } = useParams()
    const [event, setEvent] = useState<ApiEvent | null>(null)
    const [related, setRelated] = useState<ApiEvent[]>([])
    const [reviews, setReviews] = useState<ApiReview[]>([])
    const [canReview, setCanReview] = useState(false)
    const [userReview, setUserReview] = useState<ApiReview | null>(null)
    const [loading, setLoading] = useState(true)
    const [tier, setTier] = useState<'General admission' | 'VIP'>('General admission')
    const [quantity, setQuantity] = useState(1)
    const [couponInput, setCouponInput] = useState('')
    const [couponApplied, setCouponApplied] = useState<{
      code: string
      originalAmount: number
      discountAmount: number
      totalAmount: number
    } | null>(null)
    const [couponMsg, setCouponMsg] = useState('')
    const [bookingErr, setBookingErr] = useState('')
    const [bookingBusy, setBookingBusy] = useState(false)

    // Review form state
    const [rating, setRating] = useState(5)
    const [comment, setComment] = useState('')
    const [reviewMsg, setReviewMsg] = useState('')
    const [editingReviewId, setEditingReviewId] = useState<string | null>(null)

    const loadEvent = useCallback(async () => {
      if (!id) return
      setLoading(true)
      try {
        const [detailRes, revRes] = await Promise.all([
          api.events.getById(id),
          api.reviews.list(id),
        ])
        setEvent(detailRes.event)
        setCanReview(detailRes.canReview)
        setUserReview(detailRes.userReview)
        setReviews(revRes.reviews)
        const relRes = await api.events.list({ category: detailRes.event.category, limit: 4 })
        setRelated(relRes.events.filter((x) => x._id !== detailRes.event._id).slice(0, 3))
      } catch {
        setEvent(null)
      } finally {
        setLoading(false)
      }
    }, [id])

    useEffect(() => {
      loadEvent()
    }, [loadEvent, user])

    useEffect(() => {
      setCouponApplied(null)
      setCouponMsg('')
    }, [tier, quantity])

    if (loading) return <main className={`${wrap} py-12`}><p className={panel}>Loading event details…</p></main>
    if (!event) return <Missing />

    const unitPrice = event.ticketPrice + (tier === 'VIP' ? 25 : 0)
    const subtotal = unitPrice * quantity
    const finalTotal = couponApplied ? couponApplied.totalAmount : subtotal
    const organizerName =
      typeof event.organizer === 'object' && event.organizer?.name
        ? event.organizer.name
        : 'Eventify Community'

    const handleApplyCoupon = async () => {
      setCouponMsg('')
      if (!user) {
        setCouponMsg('Log in to validate and apply coupon codes.')
        return
      }
      if (!couponInput.trim()) return
      try {
        const res = await api.coupons.validate({
          code: couponInput.trim(),
          eventId: event._id,
          quantity,
          ticketTier: tier,
        })
        setCouponApplied({
          code: res.coupon.code,
          originalAmount: res.originalAmount,
          discountAmount: res.discountAmount,
          totalAmount: res.totalAmount,
        })
        setCouponMsg(`Applied ${res.coupon.code} — saved ${inr(res.discountAmount)}!`)
      } catch (err) {
        setCouponApplied(null)
        setCouponMsg(err instanceof Error ? err.message : 'Invalid coupon code.')
      }
    }

    const handleBook = async () => {
      setBookingErr('')
      if (!user) {
        nav('/login', { state: `Log in to book tickets for ${event.title}.` })
        return
      }
      setBookingBusy(true)
      try {
        const res = await api.bookings.create({
          eventId: event._id,
          quantity,
          ticketTier: tier,
          couponCode: couponApplied?.code || undefined,
        })
        loadHomeData()
        nav(`/confirmation/${res.booking.bookingId}`)
      } catch (err) {
        setBookingErr(err instanceof Error ? err.message : 'Unable to complete booking.')
      } finally {
        setBookingBusy(false)
      }
    }

    const handleReviewSubmit = async (e: FormEvent) => {
      e.preventDefault()
      setReviewMsg('')
      try {
        if (editingReviewId) {
          await api.reviews.update(editingReviewId, { rating, comment })
          setEditingReviewId(null)
          setReviewMsg('Review updated.')
        } else {
          await api.reviews.create(event._id, { rating, comment })
          setReviewMsg('Thanks for sharing your review!')
        }
        setComment('')
        await loadEvent()
      } catch (err) {
        setReviewMsg(err instanceof Error ? err.message : 'Could not save review.')
      }
    }

    const handleDeleteReview = async (reviewId: string) => {
      try {
        await api.reviews.remove(reviewId)
        setEditingReviewId(null)
        setComment('')
        setReviewMsg('Review deleted.')
        await loadEvent()
      } catch (err) {
        setReviewMsg(err instanceof Error ? err.message : 'Could not delete review.')
      }
    }

    return (
      <main className={`${wrap} space-y-7 py-10`}>
        <Link to="/explore" className={soft}>
          Back to explore
        </Link>
        <div className="overflow-hidden rounded-[24px] bg-[#eedce2]">
          <Img
            src={event.coverImage}
            alt={event.title}
            className="h-[clamp(220px,37vw,420px)] w-full object-cover"
          />
        </div>
        <div className="grid gap-6 lg:grid-cols-[1fr_365px]">
          <div className="space-y-4">
            <Heading tag={event.category} title={event.title} copy={event.description} />
            <p className="flex items-center gap-2">
              <CalendarDays size={20} />
              {day(event.eventDate)} · {event.startTime}
              {event.endTime ? ` – ${event.endTime}` : ''}
            </p>
            <p className="flex items-center gap-2">
              <MapPin size={20} />
              {event.venue}, {event.city}
              {event.address ? ` (${event.address})` : ''}
            </p>
            <p>
              Organized by <b>{organizerName}</b>
            </p>
            {event.tags && event.tags.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {event.tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-full border border-[#ead8cb] bg-[#fbf3ed] px-3 py-1 text-xs font-bold"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className={`${panel} h-fit space-y-3`}>
            <h3 className="text-xl font-bold">Tickets</h3>
            <label className="block text-sm font-bold">
              Ticket type
              <select
                className={`${field} mt-1 font-normal`}
                value={tier}
                onChange={(x) => setTier(x.target.value as 'General admission' | 'VIP')}
              >
                <option value="General admission">General admission ({inr(event.ticketPrice)})</option>
                <option value="VIP">VIP (+₹25 · {inr(event.ticketPrice + 25)})</option>
              </select>
            </label>
            <label className="block text-sm font-bold">
              Quantity
              <input
                type="number"
                min={1}
                max={Math.min(10, Math.max(1, event.availableSeats))}
                value={quantity}
                onChange={(x) => setQuantity(Math.max(1, Math.min(10, Number(x.target.value) || 1)))}
                className={`${field} mt-1 font-normal`}
              />
            </label>

            <div className="space-y-2 border-t border-[#ead8cb] pt-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#91472f]">
                Promo / Coupon code
              </label>
              <div className="flex gap-2">
                <input
                  value={couponInput}
                  onChange={(x) => setCouponInput(x.target.value.toUpperCase())}
                  placeholder="Try WELCOME20"
                  className={`${field} flex-1 uppercase`}
                />
                <button type="button" className={soft} onClick={handleApplyCoupon}>
                  Apply
                </button>
              </div>
              {couponMsg && (
                <p role="status" className="text-xs font-semibold text-[#91472f]">
                  {couponMsg}
                </p>
              )}
            </div>

            <div className="space-y-1 border-t border-[#ead8cb] pt-3 text-sm">
              <div className="flex justify-between">
                <span>Subtotal ({quantity} × {inr(unitPrice)})</span>
                <span>{inr(subtotal)}</span>
              </div>
              {couponApplied && (
                <div className="flex justify-between font-semibold text-[#91472f]">
                  <span>Discount ({couponApplied.code})</span>
                  <span>-{inr(couponApplied.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-extrabold">
                <span>Total</span>
                <span>{inr(finalTotal)}</span>
              </div>
              <p className="text-xs text-[#69554d]">
                {event.availableSeats} of {event.totalSeats} seats available
              </p>
            </div>

            {bookingErr && (
              <p role="alert" className="rounded-xl bg-[#f5dcd0] px-3 py-2 text-xs font-bold text-[#873d2a]">
                {bookingErr}
              </p>
            )}

            <button
              disabled={bookingBusy || !event.availableSeats || !isUpcomingDate(event.eventDate)}
              className={`${btn} w-full`}
              onClick={handleBook}
            >
              {bookingBusy ? 'Reserving…' : event.availableSeats ? 'Book now' : 'Sold out'}{' '}
              <ArrowRight size={17} />
            </button>
            <button
              type="button"
              aria-pressed={favoriteIds.includes(event._id)}
              className={`${soft} w-full`}
              onClick={() => toggleFavorite(event._id)}
            >
              <Heart size={17} fill={favoriteIds.includes(event._id) ? '#a94d35' : 'none'} />
              {favoriteIds.includes(event._id) ? 'Remove favourite' : 'Add to favourites'}
            </button>
            <p className="text-xs text-[#69554d]">
              Demo reservation flow. Pricing & discounts verified on server. No payment collected.
            </p>
          </div>
        </div>

        {/* Reviews & Ratings Section */}
        <section className={`${panel} space-y-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[.16em] text-[#91472f]">
                Attendee feedback
              </p>
              <h3 className="font-display text-3xl">Reviews & Ratings</h3>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl bg-[#f5e9c9] px-4 py-2 text-sm font-extrabold">
              <Star size={16} fill="#a94d35" />
              {event.totalReviews > 0
                ? `${event.averageRating.toFixed(1)} / 5 (${event.totalReviews} ${event.totalReviews === 1 ? 'review' : 'reviews'})`
                : 'No ratings yet'}
            </div>
          </div>

          {canReview && (!userReview || editingReviewId) && (
            <form onSubmit={handleReviewSubmit} className="space-y-3 rounded-2xl border border-[#ead8cb] bg-[#fbf3ed] p-4">
              <p className="text-sm font-bold">
                {editingReviewId ? 'Edit your review' : 'Leave a verified attendee review'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">Rating:</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    className={`inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-xs font-bold ${
                      rating >= n ? 'bg-[#a94d35] text-[#fff5ed]' : 'border border-[#d9c6bd] bg-[#fff8f0]'
                    }`}
                  >
                    <Star size={13} fill={rating >= n ? '#fff5ed' : 'none'} /> {n}
                  </button>
                ))}
              </div>
              <textarea
                required
                minLength={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share what stood out about this experience…"
                className={`${field} min-h-24`}
              />
              <div className="flex flex-wrap gap-2">
                <button className={btn}>{editingReviewId ? 'Save review' : 'Post review'}</button>
                {editingReviewId && (
                  <button
                    type="button"
                    className={soft}
                    onClick={() => {
                      setEditingReviewId(null)
                      setComment('')
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )}

          {reviewMsg && (
            <p role="status" className="text-sm font-semibold text-[#91472f]">
              {reviewMsg}
            </p>
          )}

          {!canReview && user && (
            <p className="text-sm text-[#69554d]">
              Book a confirmed ticket for this event to post a verified review.
            </p>
          )}

          {reviews.length > 0 ? (
            <div className="grid gap-3">
              {reviews.map((r) => {
                const isMine = user && r.user && String(r.user._id) === String(user._id)
                return (
                  <article key={r._id} className="rounded-2xl border border-[#ead8cb] bg-[#fffaf5] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <b className="text-sm">{r.user?.name || 'Attendee'}</b>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#f5e9c9] px-2.5 py-0.5 text-xs font-bold">
                          <Star size={12} fill="#a94d35" /> {r.rating}/5
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[#69554d]">{day(r.createdAt)}</span>
                        {isMine && (
                          <>
                            <button
                              type="button"
                              className="text-xs font-bold underline"
                              onClick={() => {
                                setEditingReviewId(r._id)
                                setRating(r.rating)
                                setComment(r.comment)
                              }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="text-xs font-bold text-[#a94d35] underline"
                              onClick={() => handleDeleteReview(r._id)}
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed">{r.comment}</p>
                  </article>
                )
              })}
            </div>
          ) : (
            <p className="text-sm text-[#69554d]">No reviews posted for this event yet.</p>
          )}
        </section>

        {related.length > 0 && (
          <>
            <Heading title="Related events" />
            {cards(related)}
          </>
        )}
      </main>
    )
  }

  function Missing() {
    return (
      <div className={`${wrap} py-12`}>
        <Heading title="Nothing to show here" />
        <Link className={`${btn} mt-4`} to="/explore">
          Explore events
        </Link>
      </div>
    )
  }

  function TicketView({ confirmation = false }: { confirmation?: boolean }) {
    const { id } = useParams()
    const [booking, setBooking] = useState<ApiBooking | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
      if (!id) return
      api.bookings
        .getById(id)
        .then((res) => setBooking(res.booking))
        .catch(() => setBooking(null))
        .finally(() => setLoading(false))
    }, [id])

    if (loading) return <div className="mx-auto max-w-xl px-5 py-14"><p className={panel}>Loading ticket…</p></div>
    if (!booking) return <Missing />

    return (
      <div className="mx-auto max-w-xl px-5 py-14">
        <div className={`${panel} space-y-4 bg-[#dce8dc] text-center`}>
          <span
            className={`mx-auto grid size-16 place-items-center rounded-full bg-[#bfd6bf] ${
              confirmation ? 'animate-[arrive_.45s_ease-out]' : ''
            }`}
          >
            {confirmation ? <Check size={30} /> : <Ticket size={30} />}
          </span>
          <Heading
            title={confirmation ? 'You’re going!' : 'Your event ticket'}
            copy={
              booking.bookingStatus === 'cancelled'
                ? 'This booking was cancelled and refunded (demo).'
                : confirmation
                  ? 'Your demo reservation is confirmed.'
                  : 'Demo ticket · Not valid for entry'
            }
          />
          <div className="space-y-1.5 rounded-2xl bg-[#fff7ef] p-5 text-sm">
            <b className="text-lg">{booking.event?.title || 'Event'}</b>
            {booking.event && (
              <p>
                {day(booking.event.eventDate)} · {booking.event.startTime} · {booking.event.venue},{' '}
                {booking.event.city}
              </p>
            )}
            <p className="pt-1 font-semibold">
              {booking.ticketTier} × {booking.quantity} · Total {inr(booking.totalAmount)}
            </p>
            {booking.discountAmount > 0 && (
              <p className="text-xs text-[#91472f]">
                Original {inr(booking.originalAmount)} · Saved {inr(booking.discountAmount)} ({booking.couponCode})
              </p>
            )}
            <div className="mt-3 flex flex-wrap justify-center gap-3 border-t border-[#ead8cb] pt-3 font-mono text-xs font-bold">
              <span>Booking #{booking.bookingId}</span>
              <span>Ticket #{booking.ticketCode}</span>
            </div>
          </div>
          <Link className={btn} to="/bookings">
            View my bookings
          </Link>
        </div>
      </div>
    )
  }

  function Auth({ signup = false }: { signup?: boolean }) {
    const [message, setMessage] = useState(typeof loc.state === 'string' ? loc.state : '')
    const [busy, setBusy] = useState(false)
    const [showReset, setShowReset] = useState(false)
    const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request')

    async function submit(e: FormEvent<HTMLFormElement>) {
      e.preventDefault()
      setMessage('')
      const d = new FormData(e.currentTarget)
      const email = String(d.get('email') || '').trim()
      const password = String(d.get('password') || '')

      if (signup && password !== String(d.get('confirm') || '')) {
        setMessage('Passwords must match.')
        return
      }

      setBusy(true)
      try {
        if (signup) {
          const res = await api.auth.register({
            name: String(d.get('name') || '').trim(),
            email,
            password,
            phone: String(d.get('phone') || '').trim(),
          })
          setMemoryToken(res.token)
          setUser(res.user)
          nav('/dashboard')
        } else {
          const res = await api.auth.login({ email, password })
          setMemoryToken(res.token)
          setUser(res.user)
          if (res.user.role === 'admin') nav('/admin')
          else if (res.user.role === 'organizer') nav('/organizer')
          else nav('/dashboard')
        }
      } catch (err) {
        setMessage(err instanceof Error ? err.message : 'Authentication failed.')
      } finally {
        setBusy(false)
      }
    }

    async function handleForgot(e: FormEvent<HTMLFormElement>) {
      e.preventDefault()
      setMessage('')
      const d = new FormData(e.currentTarget)
      try {
        if (resetStep === 'request') {
          await api.auth.forgotPassword(String(d.get('resetEmail') || ''))
          setMessage(
            'If an active account matches that email, a 15-minute secure reset token has been generated. Enter your reset token below to complete the reset.'
          )
          setResetStep('confirm')
        } else {
          await api.auth.resetPassword({
            token: String(d.get('resetToken') || ''),
            newPassword: String(d.get('newPassword') || ''),
          })
          setMessage('Password reset successfully. You can now log in with your new password.')
          setShowReset(false)
          setResetStep('request')
        }
      } catch (err) {
        setMessage(err instanceof Error ? err.message : 'Reset request failed.')
      }
    }

    return (
      <div className={`${wrap} grid gap-6 py-10 md:grid-cols-2`}>
        <div className="relative min-h-56 overflow-hidden rounded-[24px] bg-[#eedce2]">
          <Img src="/sunset.png" alt="Sunset festival" className="absolute size-full object-cover" />
          <div className="absolute inset-0 flex items-end bg-gradient-to-t from-[#3b2537] via-transparent to-[#eedce255] p-7 text-[#fff4eb]">
            <p className="font-display text-4xl">Discover. Book. Experience.</p>
          </div>
        </div>
        <div className={`${panel} bg-[#f8e9e8] sm:p-9`}>
          <Heading
            title={signup ? 'Create your account' : 'Welcome back'}
            copy={
              signup
                ? 'Create an Eventify account to discover and book experiences.'
                : 'Sign in with your Eventify account.'
            }
          />
          {!showReset ? (
            <form className="mt-5 grid gap-3" onSubmit={submit}>
              {signup && <Input name="name" title="Full name" minLength={2} />}
              <Input name="email" title="Email" type="email" />
              {signup && (
                <Input name="phone" title="Phone (optional)" required={false} placeholder="+91 98765 43210" />
              )}
              <Input name="password" title="Password" type="password" minLength={8} />
              {signup ? (
                <Input name="confirm" title="Confirm password" type="password" minLength={8} />
              ) : (
                <div className="flex flex-wrap justify-between gap-2">
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="checkbox" name="remember" defaultChecked />
                    Keep me signed in
                  </label>
                  <button
                    type="button"
                    className={soft}
                    onClick={() => {
                      setShowReset(true)
                      setMessage('')
                    }}
                  >
                    Forgot password?
                  </button>
                </div>
              )}
              <button disabled={busy} className={btn}>
                {busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}
              </button>
              {message && (
                <p role="status" className="text-sm font-semibold text-[#91472f]">
                  {message}
                </p>
              )}
            </form>
          ) : (
            <form className="mt-5 grid gap-3" onSubmit={handleForgot}>
              <p className="text-sm font-bold">
                {resetStep === 'request' ? 'Request a password reset' : 'Enter reset token & new password'}
              </p>
              {resetStep === 'request' ? (
                <Input name="resetEmail" title="Account email" type="email" />
              ) : (
                <>
                  <Input name="resetToken" title="Reset token" minLength={16} />
                  <Input name="newPassword" title="New password" type="password" minLength={8} />
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <button className={btn}>
                  {resetStep === 'request' ? 'Generate reset token' : 'Reset password'}
                </button>
                <button
                  type="button"
                  className={soft}
                  onClick={() => {
                    setShowReset(false)
                    setResetStep('request')
                  }}
                >
                  Back to login
                </button>
              </div>
              {message && (
                <p role="status" className="text-sm font-semibold text-[#91472f]">
                  {message}
                </p>
              )}
            </form>
          )}
          <Link
            className="mt-3 inline-flex min-h-11 items-center text-sm font-bold underline"
            to={signup ? '/login' : '/signup'}
          >
            {signup ? 'Already have an account? Log in' : 'New to Eventify? Sign up'}
          </Link>
        </div>
      </div>
    )
  }

  function BookingRows({
    list,
    onCancelled,
  }: {
    list: ApiBooking[]
    onCancelled?: () => void
  }) {
    const [confirmId, setConfirmId] = useState<string | null>(null)
    const [busyId, setBusyId] = useState<string | null>(null)
    const [errMsg, setErrMsg] = useState('')

    const doCancel = async (bookingId: string) => {
      setBusyId(bookingId)
      setErrMsg('')
      try {
        await api.bookings.cancel(bookingId)
        setConfirmId(null)
        onCancelled?.()
        loadHomeData()
      } catch (err) {
        setErrMsg(err instanceof Error ? err.message : 'Unable to cancel booking.')
      } finally {
        setBusyId(null)
      }
    }

    if (!list.length) return <p className={panel}>No bookings here yet.</p>

    return (
      <div className="grid gap-3">
        {errMsg && <p className="text-sm font-semibold text-[#91472f]">{errMsg}</p>}
        {list.map((b) => {
          const canCancel =
            b.bookingStatus === 'confirmed' && b.event && isUpcomingDate(b.event.eventDate)
          return (
            <article key={b._id} className={`${panel} flex flex-wrap items-center gap-3`}>
              <Img
                src={b.event?.coverImage || '/sunset.png'}
                alt=""
                className="size-16 rounded-xl bg-[#ead8cb] object-cover"
              />
              <div className="min-w-0 flex-1">
                <h3 className="font-bold">{b.event?.title || 'Event removed'}</h3>
                <p className="text-sm">
                  {b.event ? day(b.event.eventDate) : day(b.bookingDate)} · {b.ticketTier} × {b.quantity} ·{' '}
                  <b>{inr(b.totalAmount)}</b> ·{' '}
                  {b.bookingStatus === 'cancelled' ? 'Cancelled' : 'Confirmed'}
                </p>
                <p className="text-xs text-[#69554d]">
                  #{b.bookingId} · Ticket {b.ticketCode}
                </p>
              </div>
              <Link className={soft} to={`/ticket/${b.bookingId}`}>
                View ticket
              </Link>
              {canCancel &&
                (confirmId === b._id ? (
                  <div className="flex gap-2">
                    <button
                      className={btn}
                      disabled={busyId === b._id}
                      onClick={() => doCancel(b.bookingId)}
                    >
                      Confirm cancel
                    </button>
                    <button className={soft} onClick={() => setConfirmId(null)}>
                      Keep
                    </button>
                  </div>
                ) : (
                  <button className={soft} onClick={() => setConfirmId(b._id)}>
                    Cancel booking
                  </button>
                ))}
            </article>
          )
        })}
      </div>
    )
  }

  function UserDashboardPage() {
    const [data, setData] = useState<{
      stats: { upcomingEvents: number; totalBookings: number; favoriteCount: number }
      recentBookings: ApiBooking[]
      upcomingBookings: ApiBooking[]
    } | null>(null)
    const [loading, setLoading] = useState(true)

    const load = useCallback(async () => {
      if (!user) return
      setLoading(true)
      try {
        const res = await api.users.dashboard()
        setData(res)
      } catch {
        setData(null)
      } finally {
        setLoading(false)
      }
    }, [])

    useEffect(() => {
      load()
    }, [load])

    if (!authReady) return shell('Your dashboard', <p className={panel}>Loading workspace…</p>)
    if (!user) return shell('Welcome to Eventify', authGate('Sign in to view your bookings, favourites, and personal dashboard.'))

    const upcomingEventCards = Array.from(
      new Map(
        (data?.upcomingBookings || [])
          .filter((b) => b.event)
          .map((b) => [b.event!._id, b.event!])
      ).values()
    ).slice(0, 3)

    return shell(
      `Welcome, ${user.name}`,
      loading || !data ? (
        <p className={panel}>Loading your dashboard…</p>
      ) : (
        <>
          {stats([
            ['Upcoming events', data.stats.upcomingEvents],
            ['Total bookings', data.stats.totalBookings],
            ['Favourites', data.stats.favoriteCount],
          ])}
          <div className="flex flex-wrap gap-2">
            <Link className={btn} to="/explore">
              Explore events
            </Link>
            <Link className={soft} to="/bookings">
              My bookings
            </Link>
          </div>
          <Heading title="Recent bookings" />
          <BookingRows list={data.recentBookings.slice(0, 3)} onCancelled={load} />
          <Heading title="Coming up" />
          {cards(upcomingEventCards.length ? upcomingEventCards : homeEvents.slice(0, 3))}
        </>
      )
    )
  }

  function BookingsPage() {
    const [bookings, setBookings] = useState<ApiBooking[]>([])
    const [loading, setLoading] = useState(true)

    const load = useCallback(async () => {
      if (!user) return
      setLoading(true)
      try {
        const res = await api.bookings.myBookings()
        setBookings(res.bookings)
      } finally {
        setLoading(false)
      }
    }, [])

    useEffect(() => {
      load()
    }, [load])

    if (!authReady) return shell('My bookings', <p className={panel}>Loading…</p>)
    if (!user) return shell('My bookings', authGate('Sign in to view and manage your ticket reservations.'))

    const upcoming = bookings.filter(
      (b) => b.bookingStatus === 'confirmed' && b.event && isUpcomingDate(b.event.eventDate)
    )
    const pastOrCanceled = bookings.filter((b) => !upcoming.includes(b))

    return shell(
      'My bookings',
      loading ? (
        <p className={panel}>Loading your bookings…</p>
      ) : (
        <>
          <Heading title="Upcoming" />
          <BookingRows list={upcoming} onCancelled={load} />
          <Heading title="Past & cancelled" />
          <BookingRows list={pastOrCanceled} onCancelled={load} />
        </>
      )
    )
  }

  function FavouritesPage() {
    const [favEvents, setFavEvents] = useState<ApiEvent[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
      if (!user) return
      api.favorites
        .list()
        .then((res) => setFavEvents(res.favorites))
        .finally(() => setLoading(false))
    }, [favoriteIds.length])

    if (!authReady) return shell('Favourite events', <p className={panel}>Loading…</p>)
    if (!user) return shell('Favourite events', authGate('Sign in to view your saved favourite events.'))

    return shell('Favourite events', loading ? <p className={panel}>Loading favourites…</p> : cards(favEvents))
  }

  function ProfilePage() {
    const [profileStats, setProfileStats] = useState({ totalBookings: 0, upcomingEvents: 0, favoriteCount: 0 })
    const [profileMsg, setProfileMsg] = useState('')
    const [pwMsg, setPwMsg] = useState('')

    useEffect(() => {
      if (!user) return
      api.users.profile().then((res) => setProfileStats(res.stats)).catch(() => {})
    }, [])

    if (!authReady) return shell('Your profile', <p className={panel}>Loading…</p>)
    if (!user) return shell('Your profile', authGate('Sign in to manage your profile and password.'))

    const handleSaveProfile = async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault()
      setProfileMsg('')
      const formData = new FormData(e.currentTarget)
      try {
        const res = await api.users.updateProfile(formData)
        setUser(res.user)
        setProfileMsg('Profile saved successfully.')
      } catch (err) {
        setProfileMsg(err instanceof Error ? err.message : 'Unable to save profile.')
      }
    }

    const handleChangePassword = async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault()
      setPwMsg('')
      const form = e.currentTarget
      const d = new FormData(form)
      const newPassword = String(d.get('newPassword') || '')
      if (newPassword !== String(d.get('confirmNewPassword') || '')) {
        setPwMsg('New passwords do not match.')
        return
      }
      try {
        await api.users.changePassword({
          currentPassword: String(d.get('currentPassword') || ''),
          newPassword,
        })
        form.reset()
        setPwMsg('Password updated successfully.')
      } catch (err) {
        setPwMsg(err instanceof Error ? err.message : 'Unable to change password.')
      }
    }

    return shell(
      'Your profile',
      <>
        {stats([
          ['Total bookings', profileStats.totalBookings],
          ['Upcoming', profileStats.upcomingEvents],
          ['Favourites', profileStats.favoriteCount],
        ])}
        <div className="grid gap-6 lg:grid-cols-2">
          <form className={`${panel} grid gap-3`} onSubmit={handleSaveProfile}>
            <h3 className="text-xl font-bold">Account settings</h3>
            <p className="text-xs font-bold uppercase tracking-wider text-[#91472f]">Role: {user.role}</p>
            {user.profileImage ? (
              <Img src={user.profileImage} alt="Profile picture" className="size-20 rounded-full object-cover" />
            ) : (
              <div className="grid size-20 place-items-center rounded-full bg-[#eedce2] text-2xl font-bold">
                {user.name.charAt(0).toUpperCase() || 'E'}
              </div>
            )}
            <label className="text-sm font-bold">
              Profile picture (JPEG, PNG, WebP · max 5MB)
              <input type="file" name="profileImage" accept="image/jpeg,image/png,image/webp" className={`${field} mt-1`} />
            </label>
            <Input name="name" title="Full name" value={user.name} />
            <Input name="email" title="Email" type="email" value={user.email} />
            <Input name="phone" title="Phone" value={user.phone} required={false} />
            <button className={btn}>Save profile</button>
            {profileMsg && (
              <p role="status" className="text-sm font-semibold text-[#91472f]">
                {profileMsg}
              </p>
            )}
          </form>

          <form className={`${panel} grid h-fit gap-3`} onSubmit={handleChangePassword}>
            <h3 className="text-xl font-bold">Change password</h3>
            <Input name="currentPassword" title="Current password" type="password" />
            <Input name="newPassword" title="New password" type="password" minLength={8} />
            <Input name="confirmNewPassword" title="Confirm new password" type="password" minLength={8} />
            <button className={soft}>Update password</button>
            {pwMsg && (
              <p role="status" className="text-sm font-semibold text-[#91472f]">
                {pwMsg}
              </p>
            )}
          </form>
        </div>
      </>
    )
  }

  function organizerGuard(title: string, render: () => ReactNode) {
    if (!authReady) return shell(title, <p className={panel}>Loading…</p>, 'org')
    if (!user) {
      return shell(
        title,
        authGate('Sign in with an Organizer account to create events, manage coupons, and view analytics.'),
        'org'
      )
    }
    if (user.role !== 'organizer' && user.role !== 'admin') {
      return shell(
        title,
        <div className={`${panel} space-y-3`}>
          <p className="font-bold">Organizer access required</p>
          <p className="text-sm text-[#69554d]">
            Your account is registered as an Attendee. Create an Organizer account on Sign Up to publish events and access organizer analytics.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link className={btn} to="/dashboard">
              Back to my dashboard
            </Link>
            <button className={soft} onClick={handleLogout}>
              Log out & sign up as Organizer
            </button>
          </div>
        </div>,
        'org'
      )
    }
    return shell(title, render(), 'org')
  }

  function OrganizerDashboardPage() {
    const [dash, setDash] = useState<{
      stats: {
        totalEvents: number
        publishedEvents: number
        totalTicketsSold: number
        totalAttendees: number
        totalRevenue: number
      }
      eventWiseSales: { eventId: string; event: string; tickets: number; revenue: number }[]
      recentBookings: ApiBooking[]
    } | null>(null)
    const [monthly, setMonthly] = useState<{ month: string; revenue: number; ticketsSold: number }[]>([])
    const [ticketCodeInput, setTicketCodeInput] = useState('')
    const [verifyingTicket, setVerifyingTicket] = useState(false)
    const [verifiedBooking, setVerifiedBooking] = useState<ApiBooking | null>(null)
    const [verifyError, setVerifyError] = useState('')

    useEffect(() => {
      if (!user || (user.role !== 'organizer' && user.role !== 'admin')) return
      Promise.all([api.organizer.dashboard(), api.organizer.analytics()])
        .then(([d, a]) => {
          setDash(d)
          setMonthly(a.monthlyRevenue)
        })
        .catch(() => {})
    }, [])

    const handleVerifyTicket = async (e: FormEvent) => {
      e.preventDefault()
      const code = ticketCodeInput.trim()
      if (!code) return
      setVerifyingTicket(true)
      setVerifyError('')
      setVerifiedBooking(null)
      try {
        const res = await api.bookings.verifyTicket(code)
        setVerifiedBooking(res.booking)
      } catch (err) {
        setVerifyError(err instanceof Error ? err.message : 'Unable to verify ticket.')
      } finally {
        setVerifyingTicket(false)
      }
    }

    return organizerGuard('Organizer dashboard', () =>
      !dash ? (
        <p className={panel}>Loading organizer analytics…</p>
      ) : (
        <>
          {stats([
            ['Published events', `${dash.stats.publishedEvents} / ${dash.stats.totalEvents}`],
            ['Tickets sold', `${dash.stats.totalTicketsSold} (${dash.stats.totalAttendees} attendees)`],
            ['Demo revenue', inr(dash.stats.totalRevenue)],
          ])}
          <div className="flex flex-wrap gap-2">
            <Link className={btn} to="/create">
              Create new event
            </Link>
            <Link className={soft} to="/manage">
              Manage events & attendees
            </Link>
            <Link className={soft} to="/coupons">
              <Tag size={15} /> Manage coupons
            </Link>
          </div>
          <div className={panel}>
            <h3 className="mb-2 text-xl font-bold">Ticket verification</h3>
            <p className="mb-3 text-sm text-[#69554d]">
              Enter an attendee’s ticket code to confirm validity before event check-in.
            </p>
            <form onSubmit={handleVerifyTicket} className="flex flex-wrap gap-2">
              <input
                className={`${field} max-w-sm flex-1`}
                placeholder="e.g. TKT-2026-XXXXXX"
                value={ticketCodeInput}
                onChange={(e) => setTicketCodeInput(e.target.value)}
                required
              />
              <button className={btn} type="submit" disabled={verifyingTicket}>
                {verifyingTicket ? 'Verifying…' : 'Verify ticket'}
              </button>
            </form>
            {verifyError && <p className="mt-3 text-sm font-semibold text-[#91472f]">{verifyError}</p>}
            {verifiedBooking && (
              <div className="mt-3 rounded-xl border border-[#b7d6b7] bg-[#edf6ed] p-3 text-sm text-[#244724]">
                <p className="font-bold">
                  <Check size={15} className="mr-1 inline" /> Valid ticket · {verifiedBooking.ticketCode}
                </p>
                <p className="mt-1">
                  Event: <b>{verifiedBooking.event?.title || 'Event'}</b> · Attendee:{' '}
                  <b>{typeof verifiedBooking.user === 'object' ? verifiedBooking.user.name : 'Attendee'}</b> ·{' '}
                  {verifiedBooking.ticketTier} × {verifiedBooking.quantity}
                </p>
              </div>
            )}
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <div className={panel}>
              <h3 className="mb-4 text-xl font-bold">Ticket sales by event</h3>
              {dash.eventWiseSales.length ? (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={dash.eventWiseSales}>
                    <XAxis dataKey="event" tick={false} />
                    <Tooltip />
                    <Bar dataKey="tickets" fill="#a94d35" radius={6} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-sm text-[#69554d]">Publish an event to start tracking sales.</p>
              )}
            </div>
            <div className={panel}>
              <h3 className="mb-4 text-xl font-bold">Monthly revenue (INR)</h3>
              {monthly.length ? (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={monthly}>
                    <XAxis dataKey="month" />
                    <Tooltip />
                    <Bar dataKey="revenue" fill="#91472f" radius={6} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-sm text-[#69554d]">Confirmed bookings will populate monthly revenue.</p>
              )}
            </div>
          </div>
          <div className={panel}>
            <h3 className="mb-3 text-xl font-bold">Recent bookings</h3>
            {dash.recentBookings.length ? (
              <div className="divide-y divide-[#ead8cb]">
                {dash.recentBookings.map((b) => (
                  <div key={b._id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div>
                      <b>{b.event?.title || 'Event'}</b> ·{' '}
                      {typeof b.user === 'object' ? b.user.name : 'Attendee'} ({b.ticketTier} × {b.quantity})
                    </div>
                    <div className="font-bold">
                      {inr(b.totalAmount)} · {b.bookingStatus}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#69554d]">No bookings across your events yet.</p>
            )}
          </div>
        </>
      )
    )
  }

  function ManageEventsPage() {
    const [events, setEvents] = useState<ApiEvent[]>([])
    const [loading, setLoading] = useState(true)
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
    const [msg, setMsg] = useState('')

    const load = useCallback(async () => {
      if (!user || (user.role !== 'organizer' && user.role !== 'admin')) return
      setLoading(true)
      try {
        const res = await api.organizer.listEvents()
        setEvents(res.events)
      } finally {
        setLoading(false)
      }
    }, [])

    useEffect(() => {
      load()
    }, [load])

    const handleDelete = async (id: string) => {
      try {
        await api.organizer.deleteEvent(id)
        setConfirmDeleteId(null)
        setMsg('Event deleted and active reservations cancelled.')
        await load()
        loadHomeData()
      } catch (err) {
        setMsg(err instanceof Error ? err.message : 'Unable to delete event.')
      }
    }

    const handleTogglePublish = async (ev: ApiEvent) => {
      try {
        if (ev.status === 'published') {
          await api.events.unpublish(ev._id)
          setMsg(`"${ev.title}" moved to draft.`)
        } else {
          await api.events.publish(ev._id)
          setMsg(`"${ev.title}" published and live.`)
        }
        await load()
        loadHomeData()
      } catch (err) {
        setMsg(err instanceof Error ? err.message : 'Unable to update publication status.')
      }
    }

    return organizerGuard('Manage events', () => (
      <>
        <div className="flex flex-wrap items-center gap-3">
          <Link className={btn} to="/create">
            Create new event
          </Link>
          {msg && <p className="text-sm font-semibold text-[#91472f]">{msg}</p>}
        </div>
        {loading ? (
          <p className={panel}>Loading your events…</p>
        ) : events.length ? (
          events.map((e) => (
            <article className={`${panel} space-y-3`} key={e._id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-xl font-bold">{e.title}</h3>
                  <p className="text-sm text-[#69554d]">
                    {day(e.eventDate)} · {e.venue}, {e.city} · Status: <b>{e.status}</b>
                  </p>
                </div>
                <span className="rounded-full bg-[#f5e9c9] px-3 py-1 text-xs font-bold">
                  {e.ticketsSold || 0}/{e.totalSeats} booked · {inr(e.revenue || 0)}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link className={soft} to={`/event/${e._id}`}>
                  View event
                </Link>
                <Link className={soft} to={`/edit/${e._id}`}>
                  Edit
                </Link>
                <button className={soft} onClick={() => handleTogglePublish(e)}>
                  {e.status === 'published' ? 'Unpublish' : 'Publish'}
                </button>
                <Link className={soft} to={`/attendees/${e._id}`}>
                  View attendees
                </Link>
                {confirmDeleteId === e._id ? (
                  <>
                    <button className={btn} onClick={() => handleDelete(e._id)}>
                      Confirm delete
                    </button>
                    <button className={soft} onClick={() => setConfirmDeleteId(null)}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button className={soft} onClick={() => setConfirmDeleteId(e._id)}>
                    Delete
                  </button>
                )}
              </div>
            </article>
          ))
        ) : (
          <p className={panel}>You haven’t published any events yet.</p>
        )}
      </>
    ))
  }

  function EventFormPage() {
    const { id } = useParams()
    const [existing, setExisting] = useState<ApiEvent | null>(null)
    const [loading, setLoading] = useState(Boolean(id))
    const [errMsg, setErrMsg] = useState('')
    const [saving, setSaving] = useState(false)

    useEffect(() => {
      if (!id || !user) return
      api.organizer
        .getEvent(id)
        .then((res) => setExisting(res.event))
        .catch(() => setExisting(null))
        .finally(() => setLoading(false))
    }, [id])

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault()
      setErrMsg('')
      setSaving(true)
      const formData = new FormData(e.currentTarget)
      try {
        if (existing) {
          await api.organizer.updateEvent(existing._id, formData)
        } else {
          await api.organizer.createEvent(formData)
        }
        loadHomeData()
        nav('/manage')
      } catch (err) {
        setErrMsg(err instanceof Error ? err.message : 'Unable to save event.')
      } finally {
        setSaving(false)
      }
    }

    return organizerGuard(id ? 'Edit event' : 'Create an event', () => {
      if (loading) return <p className={panel}>Loading event…</p>
      if (id && !existing) return <p className={panel}>Event not found or access denied.</p>
      return (
        <form className={`${panel} grid gap-4 sm:grid-cols-2`} onSubmit={handleSubmit}>
          <Input name="title" title="Event title" value={existing?.title} minLength={3} />
          <label className="text-sm font-bold">
            Category
            <select name="category" className={`${field} mt-1 font-normal`} defaultValue={existing?.category || categories[0]}>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-bold sm:col-span-2">
            Description
            <textarea
              required
              minLength={10}
              name="description"
              defaultValue={existing?.description}
              className={`${field} mt-1 min-h-24 font-normal`}
            />
          </label>
          <Input name="eventDate" title="Date" type="date" value={toInputDate(existing?.eventDate)} />
          <div className="grid grid-cols-2 gap-3">
            <Input name="startTime" title="Start time" type="time" value={existing?.startTime || '18:00'} />
            <Input name="endTime" title="End time" type="time" value={existing?.endTime || '21:00'} required={false} />
          </div>
          <Input name="city" title="City" value={existing?.city} />
          <Input name="venue" title="Venue" value={existing?.venue} />
          <Input name="address" title="Street address (optional)" value={existing?.address || ''} required={false} />
          <Input
            name="tags"
            title="Tags (comma-separated)"
            value={existing?.tags?.join(', ') || ''}
            required={false}
            placeholder="music, outdoor, weekend"
          />
          <Input
            name="ticketPrice"
            title="General admission price (INR); VIP adds ₹25"
            type="number"
            min={0}
            value={existing?.ticketPrice ?? 40}
          />
          <Input
            name="totalSeats"
            title="Total seats"
            type="number"
            min={Math.max(1, existing?.soldSeats || 1)}
            value={existing?.totalSeats ?? 100}
          />
          <label className="text-sm font-bold">
            Status
            <select name="status" className={`${field} mt-1 font-normal`} defaultValue={existing?.status || 'published'}>
              <option value="published">Published</option>
              <option value="draft">Draft (hidden from public)</option>
            </select>
          </label>
          <label className="text-sm font-bold">
            Cover image (JPEG, PNG, WebP · max 5MB)
            <input className={`${field} mt-1 font-normal`} type="file" accept="image/jpeg,image/png,image/webp" name="coverImage" />
          </label>
          {errMsg && (
            <p role="alert" className="text-sm font-semibold text-[#91472f] sm:col-span-2">
              {errMsg}
            </p>
          )}
          <button disabled={saving} className={btn}>
            {saving ? 'Saving…' : existing ? 'Save changes' : 'Publish event'}
          </button>
        </form>
      )
    })
  }

  function AttendeesPage() {
    const { id } = useParams()
    const [data, setData] = useState<{ event: ApiEvent; attendees: ApiBooking[] } | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
      if (!id || !user) return
      api.organizer
        .getAttendees(id)
        .then(setData)
        .catch(() => setData(null))
        .finally(() => setLoading(false))
    }, [id])

    return organizerGuard(`Attendees${data ? ` · ${data.event.title}` : ''}`, () =>
      loading ? (
        <p className={panel}>Loading attendees…</p>
      ) : !data ? (
        <p className={panel}>Event not found or access denied.</p>
      ) : (
        <div className={panel}>
          {data.attendees.length ? (
            <div className="divide-y divide-[#ead8cb]">
              {data.attendees.map((b) => (
                <div key={b._id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <b>{typeof b.user === 'object' ? b.user.name : 'Attendee'}</b>{' '}
                    <span className="text-[#69554d]">
                      ({typeof b.user === 'object' ? b.user.email : ''})
                    </span>
                    <p className="text-xs text-[#69554d]">
                      Booking #{b.bookingId} · Ticket {b.ticketCode} · {b.ticketTier} × {b.quantity}
                    </p>
                  </div>
                  <span className="font-bold">
                    {inr(b.totalAmount)} · {b.bookingStatus}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[#69554d]">No reservations for this event yet.</p>
          )}
        </div>
      )
    )
  }

  function OrganizerCouponsPage() {
    const [coupons, setCoupons] = useState<ApiCoupon[]>([])
    const [myEvents, setMyEvents] = useState<ApiEvent[]>([])
    const [msg, setMsg] = useState('')

    const load = useCallback(async () => {
      if (!user || (user.role !== 'organizer' && user.role !== 'admin')) return
      const [cRes, eRes] = await Promise.all([api.coupons.listOrganizer(), api.organizer.listEvents()])
      setCoupons(cRes.coupons)
      setMyEvents(eRes.events)
    }, [])

    useEffect(() => {
      load().catch(() => {})
    }, [load])

    const handleCreate = async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault()
      setMsg('')
      const form = e.currentTarget
      const d = new FormData(form)
      try {
        await api.coupons.createOrganizer({
          code: String(d.get('code') || '').trim().toUpperCase(),
          discountType: d.get('discountType') === 'fixed' ? 'fixed' : 'percentage',
          discountValue: Number(d.get('discountValue')),
          maxDiscount: d.get('maxDiscount') ? Number(d.get('maxDiscount')) : null,
          minimumAmount: Number(d.get('minimumAmount') || 0),
          usageLimit: Number(d.get('usageLimit')),
          expiryDate: String(d.get('expiryDate') || ''),
          applicableEvent: String(d.get('applicableEvent') || '') || undefined,
        })
        form.reset()
        setMsg('Coupon created successfully.')
        await load()
      } catch (err) {
        setMsg(err instanceof Error ? err.message : 'Unable to create coupon.')
      }
    }

    return organizerGuard('Manage coupons', () => (
      <>
        <form className={`${panel} grid gap-3 sm:grid-cols-3`} onSubmit={handleCreate}>
          <h3 className="text-xl font-bold sm:col-span-3">Create promotional coupon</h3>
          <Input name="code" title="Coupon code" placeholder="SUMMER25" minLength={3} />
          <label className="text-sm font-bold">
            Discount type
            <select name="discountType" className={`${field} mt-1 font-normal`}>
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed amount (INR)</option>
            </select>
          </label>
          <Input name="discountValue" title="Discount value" type="number" min={1} value={15} />
          <Input name="maxDiscount" title="Max discount cap (optional)" type="number" min={0} required={false} />
          <Input name="minimumAmount" title="Minimum order (INR)" type="number" min={0} value={0} />
          <Input name="usageLimit" title="Usage limit" type="number" min={1} value={100} />
          <Input name="expiryDate" title="Expiry date" type="date" />
          <label className="text-sm font-bold sm:col-span-2">
            Applicable event (optional)
            <select name="applicableEvent" className={`${field} mt-1 font-normal`}>
              <option value="">All my events</option>
              {myEvents.map((ev) => (
                <option key={ev._id} value={ev._id}>
                  {ev.title}
                </option>
              ))}
            </select>
          </label>
          <div className="sm:col-span-3 flex flex-wrap items-center gap-3">
            <button className={btn}>Create coupon</button>
            {msg && <p className="text-sm font-semibold text-[#91472f]">{msg}</p>}
          </div>
        </form>

        <div className="grid gap-3">
          {coupons.length ? (
            coupons.map((c) => (
              <article key={c._id} className={`${panel} flex flex-wrap items-center justify-between gap-3`}>
                <div>
                  <p className="font-mono text-base font-extrabold">{c.code}</p>
                  <p className="text-sm text-[#69554d]">
                    {c.discountType === 'percentage' ? `${c.discountValue}% off` : `${inr(c.discountValue)} off`}
                    {c.maxDiscount ? ` (up to ${inr(c.maxDiscount)})` : ''} · Min {inr(c.minimumAmount)} · Used{' '}
                    {c.usedCount}/{c.usageLimit} · Expires {day(c.expiryDate)}
                  </p>
                  <p className="text-xs text-[#69554d]">
                    Scope: {typeof c.applicableEvent === 'object' && c.applicableEvent ? c.applicableEvent.title : 'All organizer events'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    className={soft}
                    onClick={async () => {
                      await api.coupons.updateOrganizer(c._id, { isActive: !c.isActive })
                      await load()
                    }}
                  >
                    {c.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    className={soft}
                    onClick={async () => {
                      await api.coupons.deleteOrganizer(c._id)
                      await load()
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </article>
            ))
          ) : (
            <p className={panel}>No coupons created yet.</p>
          )}
        </div>
      </>
    ))
  }

  function AdminPage() {
    const [bootstrapInfo, setBootstrapInfo] = useState<{
      needsBootstrap: boolean
      hasAdmin: boolean
      envConfigured: boolean
    } | null>(null)
    const [platformStats, setPlatformStats] = useState<{
      totalUsers: number
      organizers: number
      totalEvents: number
      publishedEvents: number
      totalBookings: number
      totalTicketsSold: number
      totalRevenue: number
    } | null>(null)
    const [users, setUsers] = useState<ApiUser[]>([])
    const [allEvents, setAllEvents] = useState<ApiEvent[]>([])
    const [allBookings, setAllBookings] = useState<ApiBooking[]>([])
    const [tab, setTab] = useState<'users' | 'events' | 'bookings'>('users')
    const [msg, setMsg] = useState('')
    const [confirmEventId, setConfirmEventId] = useState<string | null>(null)

    const loadAdminData = useCallback(async () => {
      const status = await api.admin.bootstrapStatus()
      setBootstrapInfo(status)
      if (user?.role === 'admin') {
        const [s, u, e, b] = await Promise.all([
          api.admin.stats(),
          api.admin.users(),
          api.admin.events(),
          api.admin.bookings(),
        ])
        setPlatformStats(s.stats)
        setUsers(u.users)
        setAllEvents(e.events)
        setAllBookings(b.bookings)
      }
    }, [])

    useEffect(() => {
      loadAdminData().catch(() => {})
    }, [loadAdminData, user])

    const handleBootstrap = async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault()
      setMsg('')
      const d = new FormData(e.currentTarget)
      try {
        const res = await api.admin.bootstrap({
          name: String(d.get('name') || ''),
          email: String(d.get('email') || ''),
          password: String(d.get('password') || ''),
        })
        setMemoryToken(res.token)
        setUser(res.user)
        setMsg('Admin account created and one-time setup locked.')
      } catch (err) {
        setMsg(err instanceof Error ? err.message : 'Unable to initialize admin account.')
      }
    }

    if (bootstrapInfo?.needsBootstrap && user?.role !== 'admin') {
      return shell(
        'Initial admin setup',
        <form className={`${panel} grid max-w-xl gap-3`} onSubmit={handleBootstrap}>
          <p className="text-sm text-[#69554d]">
            No administrator exists yet. Claim the initial admin account below to manage users, events, and bookings. This one-time form locks automatically once claimed.
          </p>
          <Input name="name" title="Admin name" value="Platform Admin" />
          <Input name="email" title="Admin email" type="email" />
          <Input name="password" title="Admin password" type="password" minLength={8} />
          <button className={btn}>
            <Shield size={16} /> Claim admin account
          </button>
          {msg && <p className="text-sm font-semibold text-[#91472f]">{msg}</p>}
        </form>,
        'admin'
      )
    }

    if (!user || user.role !== 'admin') {
      return shell(
        'Admin console',
        authGate('Sign in with an Administrator account to access platform moderation and statistics.'),
        'admin'
      )
    }

    return shell(
      'Admin console',
      <>
        {platformStats &&
          stats([
            ['Users & organizers', `${platformStats.totalUsers} (${platformStats.organizers} org)`],
            ['Published events', `${platformStats.publishedEvents} / ${platformStats.totalEvents}`],
            ['Platform revenue', `${inr(platformStats.totalRevenue)} (${platformStats.totalTicketsSold} tix)`],
          ])}
        <div className="flex flex-wrap gap-2">
          <button className={tab === 'users' ? btn : soft} onClick={() => setTab('users')}>
            Users ({users.length})
          </button>
          <button className={tab === 'events' ? btn : soft} onClick={() => setTab('events')}>
            Events ({allEvents.length})
          </button>
          <button className={tab === 'bookings' ? btn : soft} onClick={() => setTab('bookings')}>
            Bookings ({allBookings.length})
          </button>
        </div>
        {msg && <p className="text-sm font-semibold text-[#91472f]">{msg}</p>}

        {tab === 'users' && (
          <div className={`${panel} divide-y divide-[#ead8cb]`}>
            {users.map((u) => (
              <div key={u._id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <b>{u.name}</b> · {u.email}
                  <p className="text-xs text-[#69554d]">
                    Role: {u.role} · Status: {u.isActive ? 'Active' : 'Deactivated'}
                  </p>
                </div>
                {u._id !== user._id && (
                  <button
                    className={soft}
                    onClick={async () => {
                      await api.admin.toggleUserStatus(u._id)
                      await loadAdminData()
                    }}
                  >
                    {u.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'events' && (
          <div className={`${panel} divide-y divide-[#ead8cb]`}>
            {allEvents.map((ev) => (
              <div key={ev._id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <b>{ev.title}</b> · {ev.city} ({ev.status})
                  <p className="text-xs text-[#69554d]">
                    Organizer: {typeof ev.organizer === 'object' ? ev.organizer.name : 'Organizer'} ·{' '}
                    {ev.availableSeats}/{ev.totalSeats} seats left
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link className={soft} to={`/event/${ev._id}`}>
                    View
                  </Link>
                  {confirmEventId === ev._id ? (
                    <>
                      <button
                        className={btn}
                        onClick={async () => {
                          await api.admin.deleteEvent(ev._id)
                          setConfirmEventId(null)
                          setMsg('Event removed.')
                          await loadAdminData()
                          loadHomeData()
                        }}
                      >
                        Confirm remove
                      </button>
                      <button className={soft} onClick={() => setConfirmEventId(null)}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button className={soft} onClick={() => setConfirmEventId(ev._id)}>
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'bookings' && (
          <div className={`${panel} divide-y divide-[#ead8cb]`}>
            {allBookings.length ? (
              allBookings.map((b) => (
                <div key={b._id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <b>#{b.bookingId}</b> · {b.event?.title || 'Deleted event'}
                    <p className="text-xs text-[#69554d]">
                      {typeof b.user === 'object' ? `${b.user.name} (${b.user.email})` : 'Attendee'} ·{' '}
                      {b.ticketTier} × {b.quantity}
                    </p>
                  </div>
                  <span className="font-bold">
                    {inr(b.totalAmount)} · {b.bookingStatus}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-sm text-[#69554d]">No bookings on the platform yet.</p>
            )}
          </div>
        )}
      </>,
      'admin'
    )
  }

  return (
    <>
      <header className="border-b border-[#ead8cb] bg-[#fbf1e7]">
        <div className={`${wrap} flex min-h-[72px] flex-wrap items-center justify-between gap-x-5 gap-y-1 py-2`}>
          <Logo />
          <nav
            aria-label="Main navigation"
            className="order-3 flex w-full flex-wrap gap-x-5 sm:order-none sm:w-auto"
          >
            <Link className="flex min-h-11 items-center text-sm font-bold" to="/explore">
              Explore Events
            </Link>
            <Link className="flex min-h-11 items-center text-sm font-semibold" to="/dashboard">
              My Dashboard
            </Link>
            <Link className="flex min-h-11 items-center text-sm font-semibold" to="/organizer">
              For Organizers
            </Link>
            {user?.role === 'admin' && (
              <Link className="flex min-h-11 items-center text-sm font-semibold text-[#91472f]" to="/admin">
                Admin
              </Link>
            )}
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            {user ? (
              <>
                <Link to="/profile" className={soft}>
                  {user.name.split(' ')[0]}
                </Link>
                <button type="button" onClick={handleLogout} className={soft} aria-label="Log out">
                  <LogOut size={15} />
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="flex min-h-11 items-center px-2 text-sm font-bold">
                  Log in
                </Link>
                <Link to="/signup" className={btn}>
                  Get started <ArrowUpRight size={15} />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {globalNotice && (
        <div className="bg-[#f5dcd0] py-2 text-center text-sm font-semibold text-[#873d2a]">
          {globalNotice}
        </div>
      )}

      <Routes>
        <Route path="/" element={landing} />
        <Route path="/explore" element={<ExplorePage />} />
        <Route path="/event/:id" element={<Details />} />
        <Route path="/login" element={<Auth key="login" />} />
        <Route path="/signup" element={<Auth key="signup" signup />} />
        <Route path="/confirmation/:id" element={<TicketView confirmation />} />
        <Route path="/ticket/:id" element={<TicketView />} />
        <Route path="/dashboard" element={<UserDashboardPage />} />
        <Route path="/bookings" element={<BookingsPage />} />
        <Route path="/favourites" element={<FavouritesPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/organizer" element={<OrganizerDashboardPage />} />
        <Route path="/manage" element={<ManageEventsPage />} />
        <Route path="/create" element={<EventFormPage />} />
        <Route path="/edit/:id" element={<EventFormPage />} />
        <Route path="/attendees/:id" element={<AttendeesPage />} />
        <Route path="/coupons" element={<OrganizerCouponsPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Missing />} />
      </Routes>

      <footer className="mt-auto border-t border-[#ead8cb] bg-[#f1e1d8]">
        <div className={`${wrap} flex flex-wrap items-center justify-between gap-4 py-6`}>
          <div>
            <Logo />
            <p className="text-sm">Discover. Book. Experience.</p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-4 text-sm font-bold">
            {[
              ['Explore', '/explore'],
              ['My bookings', '/bookings'],
              ['Organizer studio', '/organizer'],
              ['Admin', '/admin'],
            ].map(([label, path]) => (
              <Link key={path} className="flex min-h-11 items-center" to={path}>
                {label}
              </Link>
            ))}
          </nav>
          <p className="text-sm">© {new Date().getFullYear()} Eventify</p>
        </div>
      </footer>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Eventify />
    </BrowserRouter>
  )
}
