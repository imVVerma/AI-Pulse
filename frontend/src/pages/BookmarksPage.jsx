import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { ArticleCard } from '../components/ArticleCard'

export function BookmarksPage() {
  const { data: articles, status } = useQuery({
    queryKey: ['bookmarks'],
    queryFn: async () => {
      const res = await axios.get('/api/bookmarks')
      return res.data
    }
  })

  if (status === 'pending') {
    return (
      <div className="max-w-4xl mx-auto p-4 animate-pulse">
        {[1,2].map(i => (
          <div key={i} className="h-32 bg-slate-200 rounded mb-4"></div>
        ))}
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto p-4">
      <div className="flex items-center gap-3 mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Bookmarks</h1>
        <span className="bg-blue-100 text-blue-800 text-sm font-semibold px-2.5 py-0.5 rounded-full">
          {articles?.length || 0}
        </span>
      </div>
      
      {!articles || articles.length === 0 ? (
        <div className="text-center p-12 bg-slate-50 rounded-lg border border-dashed">
          <p className="text-slate-500">Nothing saved yet — bookmark articles from the feed</p>
        </div>
      ) : (
        articles.map(article => (
          <ArticleCard key={article.id} article={article} />
        ))
      )}
    </div>
  )
}
