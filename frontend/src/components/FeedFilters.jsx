export function FeedFilters({ filter, onFilterChange }) {
  return (
    <div className="flex flex-wrap gap-2 mb-6">
      <button 
        onClick={() => onFilterChange('all')}
        className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${filter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
      >
        All
      </button>
      <button 
        onClick={() => onFilterChange('articles')}
        className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${filter === 'articles' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
      >
        Articles
      </button>
      <button 
        onClick={() => onFilterChange('tweets')}
        className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${filter === 'tweets' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
      >
        Tweets
      </button>
    </div>
  )
}
