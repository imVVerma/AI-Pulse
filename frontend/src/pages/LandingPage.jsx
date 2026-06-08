import { Link } from 'wouter'
import { Activity, Globe, Rss, Clock, ShieldCheck, Zap } from 'lucide-react'

export function LandingPage() {
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-white flex flex-col">
      {/* Hero Section */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-20 text-center max-w-4xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 font-medium text-sm mb-8 animate-fade-in">
          <Activity className="w-4 h-4" />
          <span>v1.0 Now Live</span>
        </div>
        
        <h1 className="text-5xl md:text-7xl font-extrabold text-slate-900 tracking-tight mb-6 leading-tight">
          Your central hub for <br className="hidden md:block" />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">
            AI updates
          </span>
        </h1>
        
        <p className="text-lg md:text-xl text-slate-600 mb-10 max-w-2xl leading-relaxed">
          AI Pulse aggregates the latest artificial intelligence news, research papers, and discussions from across the web into one unified, intelligent feed.
        </p>
        
        <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
          <Link href="/sign-in">
            <button className="px-8 py-3.5 rounded-lg bg-blue-600 text-white font-semibold text-lg hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200">
              Get Started for Free
            </button>
          </Link>
          <a href="#features">
            <button className="w-full px-8 py-3.5 rounded-lg bg-white border-2 border-slate-200 text-slate-700 font-semibold text-lg hover:bg-slate-50 hover:border-slate-300 transition-colors">
              Explore Features
            </button>
          </a>
        </div>
      </div>

      {/* Features Grid */}
      <div id="features" className="bg-slate-50 py-24 border-t border-slate-100">
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-slate-900 mb-4">Everything you need to stay ahead</h2>
            <p className="text-slate-600 max-w-2xl mx-auto">Stop checking ten different websites. We bring the signal to you, filtering out the noise.</p>
          </div>
          
          <div className="grid md:grid-cols-3 gap-8">
            {/* Feature 1 */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
              <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center mb-6">
                <Globe className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">Cross-Platform Feed</h3>
              <p className="text-slate-600 leading-relaxed">
                Seamlessly read articles from TechCrunch, papers from ArXiv, and top AI tweets in one timeline.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
              <div className="w-12 h-12 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center mb-6">
                <Clock className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">Read It Later</h3>
              <p className="text-slate-600 leading-relaxed">
                Found a 40-page paper while on the train? Save it to your Read Later queue and catch up when you have time.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
              <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center mb-6">
                <Zap className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">Smart Alerts</h3>
              <p className="text-slate-600 leading-relaxed">
                Set up keyword alerts (e.g., "LLaMA 4" or "OpenAI") and get notified instantly when breaking news drops.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
