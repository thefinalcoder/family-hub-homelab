self.addEventListener('push',event=>{
 const data=event.data?.json()||{}
 event.waitUntil(Promise.all([
 self.registration.showNotification('Mishriki Cloud Home',{body:'You have a family update.',icon:'/mark.svg',data:{tab:data.tab}}),
 self.navigator.setAppBadge?.(1)
 ]))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil(self.clients.openWindow('/#'+encodeURIComponent(event.notification.data?.tab||'Home')))
})
