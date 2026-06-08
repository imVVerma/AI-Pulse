import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { BellRing, CheckCircle } from 'lucide-react'

export function AlertsPage() {
  const queryClient = useQueryClient()
  const { data: alerts, status } = useQuery({
    queryKey: ['alerts', 'unread'],
    queryFn: async () => {
      const res = await axios.get('/api/alerts?unread_only=true')
      return res.data
    }
  })

  const markReadMutation = useMutation({
    mutationFn: (id) => axios.patch(`/api/alerts/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries(['alerts', 'unread'])
  })

  const markAllReadMutation = useMutation({
    mutationFn: async () => {
      if (!alerts) return
      await Promise.all(alerts.map(a => axios.patch(`/api/alerts/${a.id}/read`)))
    },
    onSuccess: () => queryClient.invalidateQueries(['alerts', 'unread'])
  })

  const handleOpen = (alert) => {
    window.open(alert.article_url, '_blank')
    markReadMutation.mutate(alert.id)
  }

  if (status === 'pending') {
    return <div className="max-w-4xl mx-auto p-4 animate-pulse">Loading alerts...</div>
  }

  return (
    <div className="max-w-4xl mx-auto p-4">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <BellRing className="w-6 h-6 text-blue-500" /> Alerts
          <span className="bg-red-100 text-red-800 text-sm font-semibold px-2.5 py-0.5 rounded-full ml-2">
            {alerts?.length || 0}
          </span>
        </h1>
        {alerts && alerts.length > 0 && (
          <button 
            onClick={() => markAllReadMutation.mutate()}
            className="text-sm text-slate-500 hover:text-slate-800 flex items-center gap-1"
          >
            <CheckCircle className="w-4 h-4" /> Mark all read
          </button>
        )}
      </div>

      {!alerts || alerts.length === 0 ? (
        <div className="text-center p-12 bg-slate-50 rounded-lg border border-dashed">
          <p className="text-slate-500">No alerts yet — bookmark some articles to build your preference profile</p>
        </div>
      ) : (
        alerts.map(alert => (
          <div key={alert.id} className="p-4 border rounded-lg mb-4 hover:bg-slate-50 transition-colors">
            <div className="flex justify-between items-start mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2 py-1 rounded-full bg-slate-100">
                  {alert.source_name}
                </span>
                <span className="text-xs text-slate-500 italic">
                  Triggered by: {alert.rule_label}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-24 h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-blue-500" 
                    style={{ width: `${Math.min(100, Math.round(alert.similarity_score * 100))}%` }}
                  ></div>
                </div>
                <span className="text-xs font-medium text-slate-600">
                  {Math.round(alert.similarity_score * 100)}% match
                </span>
              </div>
            </div>
            <button onClick={() => handleOpen(alert)} className="block mt-2 font-bold text-lg text-slate-900 hover:underline text-left w-full">
              {alert.article_title}
            </button>
            <div className="flex justify-end gap-3 mt-4">
              <button 
                onClick={() => markReadMutation.mutate(alert.id)}
                className="text-sm font-medium text-slate-500 hover:text-slate-800"
              >
                Mark read
              </button>
              <button 
                onClick={() => handleOpen(alert)}
                className="text-sm font-medium px-3 py-1 bg-slate-900 text-white rounded hover:bg-slate-800"
              >
                Open article
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  )
}
