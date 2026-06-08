import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'

export function InsightsPage() {
  const { data: stats, status: statsStatus } = useQuery({
    queryKey: ['stats'],
    queryFn: async () => {
      const res = await axios.get('/api/stats')
      return res.data
    }
  })

  const { data: rules, status: rulesStatus } = useQuery({
    queryKey: ['alertRules'],
    queryFn: async () => {
      const res = await axios.get('/api/alerts/rules')
      return res.data
    }
  })

  if (statsStatus === 'pending' || rulesStatus === 'pending') {
    return <div className="max-w-4xl mx-auto p-4">Loading insights...</div>
  }

  return (
    <div className="max-w-4xl mx-auto p-4">
      <h1 className="text-2xl font-bold text-slate-900 mb-6">Preference Insights</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg border">
          <h2 className="text-lg font-bold mb-4">Reading Activity</h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-slate-50 rounded">
              <div className="text-2xl font-bold">{stats.total_articles}</div>
              <div className="text-sm text-slate-500">Articles Found</div>
            </div>
            <div className="p-4 bg-slate-50 rounded">
              <div className="text-2xl font-bold">{stats.total_read}</div>
              <div className="text-sm text-slate-500">Articles Read</div>
            </div>
            <div className="p-4 bg-blue-50 rounded">
              <div className="text-2xl font-bold text-blue-700">{stats.total_bookmarked}</div>
              <div className="text-sm text-blue-600">Bookmarked</div>
            </div>
            <div className="p-4 bg-red-50 rounded">
              <div className="text-2xl font-bold text-red-700">{stats.alerts_this_week}</div>
              <div className="text-sm text-red-600">Alerts (Week)</div>
            </div>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg border flex flex-col">
          <h2 className="text-lg font-bold mb-4">Top Sources (Bookmarked)</h2>
          {stats.top_sources.length === 0 ? (
            <p className="text-slate-500 m-auto">No bookmarks yet.</p>
          ) : (
            <div className="flex-1 min-h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.top_sources} layout="vertical" margin={{ left: 50 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="source_name" width={100} tick={{ fontSize: 12 }} />
                  <Tooltip cursor={{ fill: '#f1f5f9' }} />
                  <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white p-6 rounded-lg border">
        <h2 className="text-lg font-bold mb-4">Your Interests</h2>
        {!rules || rules.length === 0 ? (
          <p className="text-slate-500">No interests detected. Bookmark articles to build your profile.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {rules.map(rule => {
              const count = rule.source_article_ids.split(',').length
              return (
                <div key={rule.id} className="inline-flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-800 rounded-full border border-blue-100 text-sm">
                  <span className="font-semibold">{rule.label}</span>
                  <span className="text-blue-400">•</span>
                  <span>{count} articles</span>
                  <span className="text-blue-400">•</span>
                  <span>{rule.threshold * 100}% threshold</span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
