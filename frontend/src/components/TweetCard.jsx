import { formatDistanceToNow } from 'date-fns'
import { Bookmark, Clock, Repeat, ExternalLink } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { useState } from 'react'

export function TweetCard({ article }) {
  const queryClient = useQueryClient()
  const [isRead, setIsRead] = useState(article.is_read)
  const [isBookmarked, setIsBookmarked] = useState(article.is_bookmarked)
  const [isReadLater, setIsReadLater] = useState(article.is_read_later)

  const isRetweet = article.summary && article.summary.startsWith('RT @');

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

  return (
    <div 
      onClick={handleCardClick}
      className={`flex flex-col border bg-white rounded-lg p-3 sm:p-4 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden pl-4 sm:pl-5 mb-4 cursor-pointer ${!isRead ? 'border-l-4 border-l-slate-400' : 'border-slate-200'}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-2 gap-1 sm:gap-2">
        <div className="flex items-center gap-2 text-sm flex-wrap">
          <span className="font-bold text-slate-900">{article.source_name}</span>
          <span className="text-slate-500 truncate max-w-[100px] sm:max-w-none">{article.tweet_author}</span>
          <span className="text-slate-400 hidden sm:inline">·</span>
          <span className="text-slate-500 whitespace-nowrap text-xs sm:text-sm">
            {article.published_at ? formatDistanceToNow(new Date(article.published_at), { addSuffix: true }) : 'Recently'}
          </span>
        </div>
        
        {isRetweet && (
          <span className="flex items-center gap-1 text-[10px] sm:text-xs font-semibold text-green-700 bg-green-50 px-2 py-0.5 rounded-full w-fit">
            <Repeat className="w-3 h-3" /> Retweet
          </span>
        )}
      </div>

      <p className="text-slate-800 text-[14px] sm:text-[15px] leading-snug font-mono tracking-tight mb-4 whitespace-pre-wrap break-words">
        {article.summary}
      </p>

      <div className="flex items-center gap-2 pt-2 border-t mt-1">
        <button onClick={handleReadLater} className={`p-1 rounded-full active:scale-90 transition-all ${isReadLater ? 'text-orange-500 hover:text-orange-600 bg-orange-50' : 'text-slate-400 hover:text-slate-500 hover:bg-slate-100'}`}>
          <Clock className={`w-4 h-4 ${isReadLater ? 'fill-current' : ''}`} />
        </button>
        <button onClick={handleBookmark} className={`p-1 rounded-full active:scale-90 transition-all ${isBookmarked ? 'text-yellow-500 hover:text-yellow-600 bg-yellow-50' : 'text-slate-400 hover:text-slate-500 hover:bg-slate-100'}`}>
          <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
        </button>
        <a href={article.url} target="_blank" rel="noreferrer" className="p-1 rounded-full text-slate-400 hover:text-blue-500 hover:bg-blue-50 transition-colors ml-auto" onClick={(e) => e.stopPropagation()}>
          <ExternalLink className="w-4 h-4" />
        </a>
      </div>
    </div>
  )
}
