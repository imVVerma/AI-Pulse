import { Link, useRoute } from 'wouter'
import { Activity, Search, Menu, X } from 'lucide-react'
import { SignedIn, SignedOut, UserButton } from '@clerk/clerk-react'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { useState, useEffect } from 'react'
import { SearchModal } from './SearchModal'

export function Navbar() {
  const [isFeed] = useRoute('/')
  const [isBookmarks] = useRoute('/bookmarks')
  const [isAlerts] = useRoute('/alerts')
  const [isInsights] = useRoute('/insights')
  const [isReadLater] = useRoute('/read-later')
  const [isSources] = useRoute('/sources')

  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  // Close mobile menu on route change
  useEffect(() => {
    setIsMobileMenuOpen(false)
  }, [isFeed, isBookmarks, isAlerts, isInsights, isReadLater, isSources])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setIsSearchOpen(true)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const { data: alerts } = useQuery({
    queryKey: ['alerts', 'unread'],
    queryFn: async () => {
      const res = await axios.get('/api/alerts?unread_only=true')
      return res.data
    },
    refetchInterval: 60000
  })

  const { data: readLaterCount } = useQuery({
    queryKey: ['read-later-count'],
    queryFn: async () => {
      const res = await axios.get('/api/read-later')
      return res.data.length
    },
    refetchInterval: 60000
  })

  return (
    <>
      <SearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
      <nav className="border-b bg-white sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          
          {/* Logo Section */}
          <Link href="/" className="flex items-center gap-2">
            <div className="bg-blue-600 text-white p-1 rounded-md">
              <Activity className="w-5 h-5" />
            </div>
            <div className="font-bold text-xl tracking-tight text-slate-900">
              AI Pulse
            </div>
          </Link>

          {/* Centered Navigation Tabs - Desktop Only */}
          <SignedIn>
            <div className="hidden md:flex flex-1 justify-center">
              <div className="flex gap-1 bg-slate-50 p-1 rounded-lg border border-slate-100">
                <Link href="/">
                  <span className={`px-3 py-1.5 rounded-md cursor-pointer font-medium text-sm transition-colors ${isFeed ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-900 hover:bg-white/50'}`}>
                    Feed
                  </span>
                </Link>
                <Link href="/bookmarks">
                  <span className={`px-3 py-1.5 rounded-md cursor-pointer font-medium text-sm transition-colors ${isBookmarks ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-900 hover:bg-white/50'}`}>
                    Bookmarks
                  </span>
                </Link>
                <Link href="/read-later">
                  <span className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 cursor-pointer font-medium text-sm transition-colors ${isReadLater ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-900 hover:bg-white/50'}`}>
                    Later
                    {readLaterCount > 0 && <span className="bg-orange-100 text-orange-600 text-[10px] px-1.5 py-0.5 rounded-full">{readLaterCount}</span>}
                  </span>
                </Link>
                <Link href="/alerts">
                  <span className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 cursor-pointer font-medium text-sm transition-colors ${isAlerts ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-900 hover:bg-white/50'}`}>
                    Alerts
                    {alerts && alerts.length > 0 && <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full">{alerts.length}</span>}
                  </span>
                </Link>
                <Link href="/insights">
                  <span className={`px-3 py-1.5 rounded-md cursor-pointer font-medium text-sm transition-colors ${isInsights ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-900 hover:bg-white/50'}`}>
                    Insights
                  </span>
                </Link>
                <Link href="/sources">
                  <span className={`px-3 py-1.5 rounded-md cursor-pointer font-medium text-sm transition-colors ${isSources ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500 hover:text-slate-900 hover:bg-white/50'}`}>
                    Sources
                  </span>
                </Link>
              </div>
            </div>
          </SignedIn>

          {/* Right Section */}
          <div className="flex items-center gap-2 sm:gap-4">
            <SignedIn>
              <button 
                onClick={() => setIsSearchOpen(true)}
                className="flex items-center gap-2 px-2 sm:px-3 py-1.5 text-sm text-slate-400 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors"
              >
                <Search className="w-4 h-4" />
                <span className="hidden sm:inline">Search...</span>
                <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-white border rounded text-slate-400">⌘K</kbd>
              </button>
              
              <Link href="/settings">
                <span className="hidden sm:block cursor-pointer text-sm text-slate-500 hover:text-slate-900">Settings</span>
              </Link>
              <div className="hidden sm:block w-px h-4 bg-slate-200 mx-1"></div>
            </SignedIn>
            
            <SignedIn>
              <UserButton afterSignOutUrl="/" />
              <button 
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="md:hidden p-1.5 text-slate-500 hover:bg-slate-100 rounded-md transition-colors"
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </SignedIn>
            <SignedOut>
              <Link href="/sign-in">
                <span className="cursor-pointer px-3 sm:px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors">Sign In</span>
              </Link>
            </SignedOut>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        <SignedIn>
          {isMobileMenuOpen && (
            <div className="md:hidden absolute top-16 left-0 w-full border-b bg-white px-4 py-4 space-y-2 shadow-lg">
              <Link href="/">
                <div className={`px-4 py-3 rounded-lg font-medium transition-colors ${isFeed ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`}>
                  Feed
                </div>
              </Link>
              <Link href="/bookmarks">
                <div className={`px-4 py-3 rounded-lg font-medium transition-colors ${isBookmarks ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`}>
                  Bookmarks
                </div>
              </Link>
              <Link href="/read-later">
                <div className={`px-4 py-3 rounded-lg flex items-center justify-between font-medium transition-colors ${isReadLater ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`}>
                  Read Later
                  {readLaterCount > 0 && <span className="bg-orange-100 text-orange-600 text-xs px-2 py-0.5 rounded-full">{readLaterCount}</span>}
                </div>
              </Link>
              <Link href="/alerts">
                <div className={`px-4 py-3 rounded-lg flex items-center justify-between font-medium transition-colors ${isAlerts ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`}>
                  Alerts
                  {alerts && alerts.length > 0 && <span className="bg-red-500 text-white text-xs px-2 py-0.5 rounded-full">{alerts.length}</span>}
                </div>
              </Link>
              <Link href="/insights">
                <div className={`px-4 py-3 rounded-lg font-medium transition-colors ${isInsights ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`}>
                  Insights
                </div>
              </Link>
              <Link href="/sources">
                <div className={`px-4 py-3 rounded-lg font-medium transition-colors ${isSources ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`}>
                  Sources
                </div>
              </Link>
              <Link href="/settings">
                <div className="px-4 py-3 rounded-lg font-medium text-slate-600 hover:bg-slate-50 transition-colors">
                  Settings
                </div>
              </Link>
            </div>
          )}
        </SignedIn>
      </nav>
    </>
  )
}
