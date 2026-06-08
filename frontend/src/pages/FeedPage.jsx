import { useState, useEffect } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useInView } from 'react-intersection-observer'
import axios from 'axios'
import { RefreshCw } from 'lucide-react'
import { ArticleCard } from '../components/ArticleCard'
import { TweetCard } from '../components/TweetCard'
import { FeedFilters } from '../components/FeedFilters'

export function FeedPage() {
  const [filter, setFilter] = useState('all')
  const { ref, inView } = useInView()
  const queryClient = useQueryClient()
  
  const crawlMutation = useMutation({
    mutationFn: () => axios.post('/api/crawl'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['articles'] })
    }
  })

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    status
  } = useInfiniteQuery({
    queryKey: ['articles', filter],
    queryFn: async ({ pageParam = 1 }) => {
      let url = `/api/articles?page=${pageParam}`
      if (filter === 'articles') url += `&source_type=rss,arxiv,scrape`
      if (filter === 'tweets') url += `&source_type=twitter`
      
      const res = await axios.get(url)
      return res.data
    },
    getNextPageParam: (lastPage) => lastPage.page < lastPage.pages ? lastPage.page + 1 : undefined,
  })

  useEffect(() => {
    if (inView && hasNextPage) {
      fetchNextPage()
    }
  }, [inView, hasNextPage, fetchNextPage])

  return (
    <div className="max-w-4xl mx-auto p-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-4">
        <h1 className="text-2xl font-bold text-slate-900">Your Feed</h1>
        <button 
          onClick={() => crawlMutation.mutate()}
          disabled={crawlMutation.isPending}
          className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${crawlMutation.isPending ? 'animate-spin' : ''}`} />
          {crawlMutation.isPending ? 'Refreshing...' : 'Refresh Feed'}
        </button>
      </div>
      <FeedFilters filter={filter} onFilterChange={setFilter} />
      
      {status === 'pending' ? (
        <p className="text-slate-500 animate-pulse">Loading feed...</p>
      ) : status === 'error' ? (
        <p className="text-red-500">Error loading feed</p>
      ) : (
        <>
          {data.pages.map((page, i) => (
            <div key={i}>
              {page.items.map(article => (
                article.is_tweet 
                  ? <TweetCard key={article.id} article={article} />
                  : <ArticleCard key={article.id} article={article} />
              ))}
            </div>
          ))}
          <div ref={ref} className="py-4 text-center text-slate-500">
            {isFetchingNextPage ? 'Loading more...' : hasNextPage ? 'Scroll for more' : 'No more articles'}
          </div>
        </>
      )}
    </div>
  )
}
