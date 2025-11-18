import { useState } from 'react'
import { NewsCard } from '../components'
import type { NewsItem } from '../shared/types'

// 模拟数据 - 热点解析
const mockAnalysisData: NewsItem[] = [
  {
    id: '1',
    url: 'https://example.com/news1',
    title: 'AI技术突破：ChatGPT-5即将发布，能力将大幅提升',
    source: 'tech',
    hotRank: 1,
    category: '科技',
    publishTime: Date.now() - 3600000,
    fetchTime: Date.now(),
    extra: {
      info: 'AI行业重大突破',
      hover: 'OpenAI即将发布新一代语言模型'
    }
  },
  {
    id: '2',
    url: 'https://example.com/news2',
    title: '全球经济趋势分析：2025年投资新方向',
    source: 'finance',
    hotRank: 2,
    category: '经济',
    publishTime: Date.now() - 7200000,
    fetchTime: Date.now(),
    extra: {
      info: '深度市场分析',
      hover: '专家解读2025年投资趋势'
    }
  },
  {
    id: '3',
    url: 'https://example.com/news3',
    title: '新能源革命：电动车市场迎来新机遇',
    source: 'auto',
    hotRank: 3,
    category: '产业',
    publishTime: Date.now() - 10800000,
    fetchTime: Date.now(),
    extra: {
      info: '产业深度解析',
      hover: '电动车产业链全面分析'
    }
  }
]

export function Page2() {
  const [activeTab, setActiveTab] = useState<'analysis' | 'trend' | 'prediction'>('analysis')

  return (
    <div className='max-w-7xl mx-auto p-4 md:p-6'>
      <div className='mb-6 text-center'>
        <h1 className='text-3xl font-bold mb-2 bg-gradient-to-r from-blue-500 to-purple-500 bg-clip-text text-transparent'>
          热点深度解析
        </h1>
        <p className='text-neutral-600 dark:text-neutral-400'>
          专业分析热点事件，洞察背后逻辑
        </p>
      </div>

      <div className='flex justify-center mb-6'>
        <div className='flex bg-neutral-400/10 rounded-lg p-1'>
          <button
            onClick={() => setActiveTab('analysis')}
            className={[
              'px-4 py-2 rounded-md transition-all',
              activeTab === 'analysis' ? 'bg-blue-500 text-white' : 'hover:bg-neutral-400/10'
            ].join(' ')}
          >
            事件分析
          </button>
          <button
            onClick={() => setActiveTab('trend')}
            className={[
              'px-4 py-2 rounded-md transition-all',
              activeTab === 'trend' ? 'bg-blue-500 text-white' : 'hover:bg-neutral-400/10'
            ].join(' ')}
          >
            趋势追踪
          </button>
          <button
            onClick={() => setActiveTab('prediction')}
            className={[
              'px-4 py-2 rounded-md transition-all',
              activeTab === 'prediction' ? 'bg-blue-500 text-white' : 'hover:bg-neutral-400/10'
            ].join(' ')}
          >
            预测展望
          </button>
        </div>
      </div>

      {activeTab === 'analysis' && (
        <div>
          <div className='mb-4 p-4 bg-blue-500/10 border border-blue-500/20 rounded-lg'>
            <h2 className='text-xl font-semibold mb-2'>📊 实时热点分析</h2>
            <p className='text-neutral-600 dark:text-neutral-400'>
              基于全网数据实时分析当前最受关注的话题，深度解读事件背景和发展脉络
            </p>
          </div>
          <div className='text-center py-10'>
            <div className='i-ph:news text-4xl text-blue-500 mx-auto mb-4' />
            <h2 className='text-xl font-semibold mb-4'>事件分析功能开发中</h2>
            <p className='text-neutral-600 dark:text-neutral-400 mb-6'>
              即将上线：深度事件分析、多维度数据解读、智能关联分析
            </p>
            <div className='max-w-2xl mx-auto'>
              <div className='bg-blue-500/10 border border-blue-500/20 rounded-lg p-6 text-left'>
                <h3 className='font-semibold mb-3'>🔍 当前热点事件</h3>
                <ul className='space-y-2 text-sm text-neutral-600 dark:text-neutral-400'>
                  {mockAnalysisData.map((item) => (
                    <li key={item.id} className='flex items-start gap-2'>
                      <span className='text-blue-500 mt-1'>•</span>
                      <div>
                        <div className='font-medium text-neutral-800 dark:text-neutral-200'>
                          {item.title}
                        </div>
                        <div className='text-xs mt-1'>
                          {item.extra?.info}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'trend' && (
        <div className='text-center py-10'>
          <div className='i-ph:trend-up text-4xl text-green-500 mx-auto mb-4' />
          <h2 className='text-xl font-semibold mb-4'>趋势追踪功能开发中</h2>
          <p className='text-neutral-600 dark:text-neutral-400'>
            即将上线：多维度趋势分析、情感趋势图、热度变化曲线
          </p>
        </div>
      )}

      {activeTab === 'prediction' && (
        <div className='text-center py-10'>
          <div className='i-ph:crystal-ball text-4xl text-purple-500 mx-auto mb-4' />
          <h2 className='text-xl font-semibold mb-4'>预测展望功能开发中</h2>
          <p className='text-neutral-600 dark:text-neutral-400'>
            即将上线：AI智能预测、热点发酵预测、影响范围评估
          </p>
        </div>
      )}
    </div>
  )
}
