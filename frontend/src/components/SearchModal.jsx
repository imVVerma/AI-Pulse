import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { Search, X, Bookmark, Filter } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'

export function SearchModal({ isOpen, onClose }) {
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [sourceType, setSourceType] = useState('')
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 300)
    return () => clearTimeout(timer)
  }, [query])

  const { data, status } = useQuery({
    queryKey: ['search', debouncedQuery, sourceType, bookmarkedOnly],
    queryFn: async () => {
      let url = `/api/search?q=${encodeURIComponent(debouncedQuery)}`
      if (sourceType) url += `&source_type=${sourceType}`
      if (bookmarkedOnly) url += `&bookmarked_only=true`
      const res = await axios.get(url)
      return res.data
    },
    enabled: debouncedQuery.length >= 2,
  })

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  if (!isOpen) return null

  const handleResultClick = async (article) => {
    window.open(article.url, '_blank')
    await axios.patch(`/api/articles/${article.id}/read`, { is_read: true })
    onClose()
  }

  const handleBookmark = async (e, article) => {
    e.stopPropagation()
    if (article.is_bookmarked) {
      await axios.delete(`/api/bookmarks/${article.id}`)
    } else {
      await axios.post(`/api/bookmarks/${article.id}`)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-slate-900/50 backdrop-blur-sm" onClick={onClose}>
      <div 
        className="w-full max-w-2xl bg-white rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center px-4 py-3 border-b">
          <Search className="w-5 h-5 text-slate-400 mr-3" />
          <input
            type="text"
            autoFocus
            placeholder="Search articles and tweets..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 text-lg outline-none placeholder-slate-400"
          />
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 rounded">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-3 px-4 py-2 border-b bg-slate-50 text-sm">
          <Filter className="w-4 h-4 text-slate-400" />
          <select 
            value={sourceType} 
            onChange={(e) => setSourceType(e.target.value)}
            className="bg-transparent text-slate-600 font-medium outline-none cursor-pointer"
          >
            <option value="">All sources</option>
            <option value="rss">Articles (RSS)</option>
            <option value="twitter">Tweets (X)</option>
            <option value="arxiv">Papers (arXiv)</option>
          </select>
          <label className="flex items-center gap-1.5 text-slate-600 font-medium cursor-pointer ml-4">
            <input 
              type="checkbox" 
              checked={bookmarkedOnly} 
              onChange={(e) => setBookmarkedOnly(e.target.checked)} 
            />
            Saved only
          </label>
        </div>

        <div className="overflow-y-auto flex-1 p-2">
          {debouncedQuery.length < 2 ? (
            <div className="p-8 text-center text-slate-500">
              Type at least 2 characters to search...
            </div>
          ) : status === 'pending' ? (
            <div className="p-8 text-center text-slate-500 animate-pulse">
              Searching...
            </div>
          ) : data?.items?.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              No results for "{debouncedQuery}"
            </div>
          ) : (
            <div className="space-y-1">
              {data?.items.map(item => (
                <div 
                  key={item.id} 
                  onClick={() => handleResultClick(item)}
                  className="flex flex-col p-3 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors"
                >
                  <div className="flex justify-between items-center mb-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold">{item.source_name}</span>
                      <span>·</span>
                      <span>{item.published_at ? formatDistanceToNow(new Date(item.published_at), { addSuffix: true }) : 'Recently'}</span>
                    </div>
                    <button 
                      onClick={(e) => handleBookmark(e, item)}
                      className={`text-slate-400 hover:text-yellow-500 ${item.is_bookmarked ? 'text-yellow-500 fill-current' : ''}`}
                    >
                      <Bookmark className="w-4 h-4" />
                    </button>
                  </div>
                  <h4 className="font-bold text-slate-900 mb-1">{item.title}</h4>
                  <p 
                    className="text-sm text-slate-600 line-clamp-2"
                    dangerouslySetInnerHTML={{ __html: item.summary }}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
