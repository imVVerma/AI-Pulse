import { useState } from 'react'
import { formatDistanceToNow } from 'date-fns'
import { Bookmark, Clock } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'

export function ArticleCard({ article }) {
  const queryClient = useQueryClient()
  const [isRead, setIsRead] = useState(article.is_read)
  const [isBookmarked, setIsBookmarked] = useState(article.is_bookmarked)
  const [isReadLater, setIsReadLater] = useState(article.is_read_later)

  const readMutation = useMutation({
    mutationFn: (id) => axios.patch(`/api/articles/${id}/read`, { is_read: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['articles'] })
    }
  })

  const bookmarkMutation = useMutation({
    mutationFn: (id) => isBookmarked ? axios.delete(`/api/bookmarks/${id}`) : axios.post(`/api/bookmarks/${id}`),
    onMutate: async () => {
      setIsBookmarked(!isBookmarked)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['articles'] })
      queryClient.invalidateQueries({ queryKey: ['bookmarks'] })
    },
    onError: () => setIsBookmarked(isBookmarked)
  })

  const readLaterMutation = useMutation({
    mutationFn: (id) => isReadLater ? axios.delete(`/api/read-later/${id}`) : axios.post(`/api/read-later/${id}`),
    onMutate: async () => {
      setIsReadLater(!isReadLater)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['articles'] })
      queryClient.invalidateQueries({ queryKey: ['read-later'] })
    },
    onError: () => setIsReadLater(isReadLater)
  })

  const handleCardClick = () => {
    if (!isRead) {
      setIsRead(true)
      readMutation.mutate(article.id)
    }
  }

  const handleBookmark = (e) => {
    e.stopPropagation()
    bookmarkMutation.mutate(article.id)
  }

  const handleReadLater = (e) => {
    e.stopPropagation()
    readLaterMutation.mutate(article.id)
  }

  const sourceColors = {
    rss: 'bg-blue-100 text-blue-800',
    arxiv: 'bg-purple-100 text-purple-800',
    scrape: 'bg-gray-100 text-gray-800',
    twitter: 'bg-slate-100 text-slate-800'
  }

  const sourceIcons = {
    rss: '📡',
    arxiv: '📄',
    scrape: '🌐',
    twitter: '𝕏'
  }

  return (
    <div 
      onClick={handleCardClick}
      className={`p-3 sm:p-4 border rounded-lg mb-4 cursor-pointer hover:bg-slate-50 transition-colors ${!isRead ? 'border-l-4 border-l-blue-500' : 'border-slate-200'}`}
    >
      <div className="flex justify-between items-start">
        <div className="flex gap-2 items-center mb-2 flex-wrap">
          <span className={`flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full ${sourceColors[article.source_type] || 'bg-slate-100'}`}>
            <span>{sourceIcons[article.source_type] || '📄'}</span> {article.source_name}
          </span>
          <span className="text-xs text-slate-500">
            {article.published_at ? formatDistanceToNow(new Date(article.published_at), { addSuffix: true }) : formatDistanceToNow(new Date(article.fetched_at), { addSuffix: true })}
          </span>
        </div>
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button onClick={handleReadLater} className={`p-1 rounded-full active:scale-90 transition-all ${isReadLater ? 'text-orange-500 hover:text-orange-600 bg-orange-50' : 'text-slate-400 hover:text-slate-500 hover:bg-slate-100'}`}>
            <Clock className={`w-5 h-5 ${isReadLater ? 'fill-current' : ''}`} />
          </button>
          <button onClick={handleBookmark} className={`p-1 rounded-full active:scale-90 transition-all ${isBookmarked ? 'text-yellow-500 hover:text-yellow-600 bg-yellow-50' : 'text-slate-400 hover:text-slate-500 hover:bg-slate-100'}`}>
            <Bookmark className={`w-5 h-5 ${isBookmarked ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>
      <a href={article.url} target="_blank" rel="noreferrer" className="block mt-1 font-bold text-lg text-slate-900 hover:underline break-words" onClick={(e) => e.stopPropagation()}>
        {article.title}
      </a>
      {article.summary && (
        <p className="mt-2 text-slate-600 text-sm line-clamp-2">
          {article.summary}
        </p>
      )}
    </div>
  )
}
