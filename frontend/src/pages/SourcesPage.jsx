import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { Trash2, RefreshCw, Plus } from 'lucide-react'

export function SourcesPage() {
  const queryClient = useQueryClient()
  const [newSource, setNewSource] = useState({ name: '', url: '', source_type: 'rss' })

  const { data: sources, status } = useQuery({
    queryKey: ['sources'],
    queryFn: async () => {
      const res = await axios.get('/api/sources')
      return res.data
    }
  })

  const addMutation = useMutation({
    mutationFn: (source) => axios.post('/api/sources', source),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sources'] })
      setNewSource({ name: '', url: '', source_type: 'rss' })
    }
  })

  const toggleMutation = useMutation({
    mutationFn: ({ id, is_active }) => axios.patch(`/api/sources/${id}`, { is_active }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sources'] })
  })

  const deleteMutation = useMutation({
    mutationFn: (id) => axios.delete(`/api/sources/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sources'] })
  })

  const crawlMutation = useMutation({
    mutationFn: (id) => axios.post(`/api/sources/${id}/crawl`),
    onSuccess: (data) => alert(data.data.message),
    onError: () => alert("Failed to crawl source")
  })

  const handleAdd = (e) => {
    e.preventDefault()
    addMutation.mutate(newSource)
  }

  if (status === 'pending') return <div className="p-8 text-center text-slate-500">Loading sources...</div>

  return (
    <div className="max-w-4xl mx-auto p-4">
      <h1 className="text-2xl font-bold text-slate-900 mb-6">Source Management</h1>

      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm mb-8">
        <h2 className="text-lg font-bold text-slate-800 mb-4">Add New Source</h2>
        <form onSubmit={handleAdd} className="flex gap-4 items-end">
          <div className="flex-1">
            <label className="block text-sm font-medium text-slate-700 mb-1">Name</label>
            <input 
              required
              type="text" 
              className="w-full border rounded-md px-3 py-2 outline-none focus:border-blue-500" 
              value={newSource.name} 
              onChange={e => setNewSource({...newSource, name: e.target.value})} 
            />
          </div>
          <div className="flex-1">
            <label className="block text-sm font-medium text-slate-700 mb-1">URL</label>
            <input 
              required
              type="url" 
              className="w-full border rounded-md px-3 py-2 outline-none focus:border-blue-500" 
              value={newSource.url} 
              onChange={e => setNewSource({...newSource, url: e.target.value})} 
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Type</label>
            <select 
              className="w-full border rounded-md px-3 py-2 outline-none focus:border-blue-500 bg-white"
              value={newSource.source_type} 
              onChange={e => setNewSource({...newSource, source_type: e.target.value})} 
            >
              <option value="rss">RSS</option>
              <option value="twitter">Twitter / Nitter</option>
              <option value="arxiv">arXiv</option>
              <option value="scrape">Web Scrape</option>
            </select>
          </div>
          <button 
            type="submit" 
            disabled={addMutation.isPending}
            className="bg-blue-600 text-white px-4 py-2 rounded-md font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            <Plus className="w-5 h-5" />
          </button>
        </form>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              <th className="px-4 py-3 text-sm font-semibold text-slate-600">Active</th>
              <th className="px-4 py-3 text-sm font-semibold text-slate-600">Name</th>
              <th className="px-4 py-3 text-sm font-semibold text-slate-600">Type</th>
              <th className="px-4 py-3 text-sm font-semibold text-slate-600 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sources?.map(source => (
              <tr key={source.id} className="hover:bg-slate-50 transition-colors">
                <td className="px-4 py-3">
                  <input 
                    type="checkbox" 
                    checked={source.is_active} 
                    onChange={e => toggleMutation.mutate({ id: source.id, is_active: e.target.checked })} 
                    className="w-4 h-4 cursor-pointer"
                  />
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">{source.name}</div>
                  <div className="text-xs text-slate-500 truncate max-w-[300px]">{source.url}</div>
                </td>
                <td className="px-4 py-3">
                  <span className="bg-slate-100 text-slate-600 px-2 py-1 rounded text-xs font-mono uppercase">
                    {source.source_type}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button 
                    onClick={() => crawlMutation.mutate(source.id)}
                    className="p-1.5 text-slate-400 hover:text-blue-600 rounded mr-2"
                    title="Crawl now"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={() => deleteMutation.mutate(source.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                    title="Delete source"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
