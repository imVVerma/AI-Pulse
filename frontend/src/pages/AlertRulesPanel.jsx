import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { Settings, Trash2, BellOff, Bell } from 'lucide-react'

export function AlertRulesPanel() {
  const queryClient = useQueryClient()
  const { data: rules, status } = useQuery({
    queryKey: ['alertRules'],
    queryFn: async () => {
      const res = await axios.get('/api/alerts/rules')
      return res.data
    }
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, ...data }) => axios.patch(`/api/alerts/rules/${id}`, data),
    onSuccess: () => queryClient.invalidateQueries(['alertRules'])
  })

  const deleteMutation = useMutation({
    mutationFn: (id) => axios.delete(`/api/alerts/rules/${id}`),
    onSuccess: () => queryClient.invalidateQueries(['alertRules'])
  })

  if (status === 'pending') return <div className="max-w-3xl mx-auto p-4">Loading settings...</div>

  return (
    <div className="max-w-3xl mx-auto p-4">
      <h1 className="text-2xl font-bold text-slate-900 mb-6 flex items-center gap-2">
        <Settings className="w-6 h-6" /> Alert Rules
      </h1>
      
      {!rules || rules.length === 0 ? (
        <p className="text-slate-500">No active rules.</p>
      ) : (
        <div className="space-y-4">
          {rules.map(rule => {
            const isMuted = rule.muted_until && new Date(rule.muted_until) > new Date()
            
            return (
              <div key={rule.id} className={`p-4 bg-white border rounded-lg ${!rule.is_active ? 'opacity-50' : ''}`}>
                <div className="flex justify-between items-center mb-4">
                  <h3 className="font-bold text-lg">{rule.label}</h3>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => updateMutation.mutate({ 
                        id: rule.id, 
                        muted_until: isMuted ? null : new Date(Date.now() + 86400000).toISOString() 
                      })}
                      className="p-2 text-slate-500 hover:bg-slate-100 rounded"
                      title={isMuted ? "Unmute" : "Mute for 24h"}
                    >
                      {isMuted ? <BellOff className="w-4 h-4 text-orange-500" /> : <Bell className="w-4 h-4" />}
                    </button>
                    <button
                      onClick={() => deleteMutation.mutate(rule.id)}
                      className="p-2 text-red-500 hover:bg-red-50 rounded"
                      title="Delete rule"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <label className="text-sm font-medium text-slate-700 whitespace-nowrap min-w-[120px]">
                    Threshold: {rule.threshold}
                  </label>
                  <input
                    type="range"
                    min="0.5" max="0.95" step="0.05"
                    value={rule.threshold}
                    onChange={(e) => updateMutation.mutate({ id: rule.id, threshold: parseFloat(e.target.value) })}
                    className="w-full"
                  />
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={rule.is_active}
                      onChange={(e) => updateMutation.mutate({ id: rule.id, is_active: e.target.checked })}
                    />
                    Active
                  </label>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
