import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { ArticleCard } from '../components/ArticleCard'
import { TweetCard } from '../components/TweetCard'

export function ReadLaterPage() {
  const { data: articles, status, refetch } = useQuery({
    queryKey: ['read-later'],
    queryFn: async () => {
      const res = await axios.get('/api/read-later')
      return res.data
    }
  })

  const clearQueue = async () => {
    if (confirm("Are you sure you want to clear your Read Later queue?")) {
      await axios.post('/api/read-later/clear')
      refetch()
    }
  }

  return (
    <div className="max-w-4xl mx-auto p-4">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Read Later</h1>
        {articles?.length > 0 && (
          <button 
            onClick={clearQueue}
            className="text-sm text-red-600 hover:text-red-700 font-medium px-3 py-1.5 rounded hover:bg-red-50 transition-colors"
          >
            Clear queue
          </button>
        )}
      </div>

      {status === 'pending' ? (
        <p className="text-slate-500 animate-pulse">Loading...</p>
      ) : articles?.length === 0 ? (
        <p className="text-slate-500 text-center py-12">Your read later queue is empty.</p>
      ) : (
        <div className="space-y-4">
          {articles?.map(article => (
            article.is_tweet 
              ? <TweetCard key={article.id} article={article} />
              : <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      )}
    </div>
  )
}
