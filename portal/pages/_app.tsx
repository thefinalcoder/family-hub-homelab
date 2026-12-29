import Head from 'next/head'
import {useEffect} from 'react'
import '../style.css'
import '../mobile.css'

export default function App({Component,pageProps}:any){
 useEffect(()=>{
  const viewport=window.visualViewport
  if(!viewport)return
  function position(){
   if(!viewport||viewport.scale!==1)return
   const style=document.documentElement.style
   style.setProperty('--visible-height',viewport.height+'px')
   style.setProperty('--viewport-top',viewport.offsetTop+'px')
  }
  position()
  viewport.addEventListener('resize',position)
  viewport.addEventListener('scroll',position)
  return ()=>{
   viewport.removeEventListener('resize',position)
   viewport.removeEventListener('scroll',position)
  }
 },[])
 return <>
  <Head>
   <title>Mishriki Cloud · Family home</title>
   <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/>
   <meta name="mobile-web-app-capable" content="yes"/>
   <meta name="apple-mobile-web-app-capable" content="yes"/>
   <meta name="apple-mobile-web-app-title" content="Mishriki Cloud"/>
   <meta name="apple-mobile-web-app-status-bar-style" content="default"/>
   <meta name="theme-color" content="#f7f6ef" key="theme"/>
   <link rel="icon" href="/mark.svg"/>
   <link rel="apple-touch-icon" sizes="180x180" href="/mark.svg"/>
   <link rel="manifest" crossOrigin="use-credentials" href="/site.webmanifest"/>
  </Head>
  <Component {...pageProps}/>
 </>
}
