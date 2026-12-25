// SillyTavern remains the sole owner of the chat, generation and drafts.
(() => {
    const init = () => {
        const bar = document.querySelector('#top-settings-holder');
        if (!bar || document.getElementById('kk-pip-toggle')) return;
        const button = document.createElement('button');
        button.id = 'kk-pip-toggle';
        button.type = 'button';
        button.title = '酒馆悬浮窗 · 打开 / 收回';
        button.setAttribute('aria-label', button.title);
        button.className = 'fa-solid fa-window-restore';
        button.style.cssText = 'align-self:center;background:none;border:0;color:inherit;cursor:pointer;font-size:1.05em;padding:0 .3em;flex:none';
        bar.append(button);
        let pip, busy = false;
        button.onclick = async () => {
            if (pip && !pip.closed) return pip.close();
            if (busy) return;
            if (!window.documentPictureInPicture) {
                return alert('请在电脑端新版 Chrome 或 Edge 中，用 localhost、127.0.0.1 或 HTTPS 打开酒馆。');
            }
            busy = true;
            const lifetime = new AbortController();
            try {
                pip = await window.documentPictureInPicture.requestWindow({ width: 500, height: 810 });
                pip.addEventListener('pagehide', () => lifetime.abort(), {once:true});
                button.setAttribute('aria-pressed', 'true');
                lifetime.signal.addEventListener('abort', () => {
                    button.setAttribute('aria-pressed','false');
                    pip = null;
                });
                mirror(pip, lifetime.signal);
            } catch (error) {
                pip?.close();
                lifetime.abort();
                alert('打开悬浮窗失败：' + error.message);
            } finally { busy = false; }
        };
    };
    function mirror(win, signal) {
        const doc = win.document;
        const source = new WeakMap(), copies = new WeakMap();
        const base = doc.createElement('base');
        base.href = document.baseURI;
        doc.head.append(base);
        const layout = doc.createElement('style');
        layout.textContent = `
            html:root,html body {--sheldWidth:100vw!important}
            body #sheld,body #top-bar,body #top-settings-holder {width:100%!important;max-width:100%!important;left:0!important;right:0!important}
            body #sheld {top:var(--topBarBlockSize)!important;height:calc(100dvh - var(--topBarBlockSize))!important;bottom:0!important}
            #top-settings-holder .drawer-icon {font-size:min(4.7vw,1.5rem)!important}
            #top-settings-holder > * {min-width:0}
            #sheldheader {display:none!important}
            #kk-pip-toggle {color:var(--SmartThemeQuoteColor)!important}
            .kk-pip-original {cursor:pointer;padding:.45em;color:inherit;background:transparent;border:1px solid currentColor;border-radius:6px}
        `;
        function styles(){
            doc.head.querySelectorAll('[data-kk-copy]').forEach(n=>n.remove());
            for(const node of document.head.querySelectorAll('style,link[rel="stylesheet"]')){
                const copy=doc.importNode(node,true);
                copy.setAttribute('data-kk-copy','');
                doc.head.append(copy);
            }
            doc.head.append(layout);
        }
        styles();
        const watch = (target, callback, options) => {
            const observer = new MutationObserver(callback);
            observer.observe(target, options);
            signal.addEventListener('abort', () => observer.disconnect(), {once:true});
        };
        watch(document.head, records=>{
            if(records.some(r=>r.target.parentElement?.matches('style') || r.target.matches?.('style,link') ||
                [...r.addedNodes,...r.removedNodes].some(n=>n.matches?.('style,link[rel="stylesheet"]')))) styles();
        }, {subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['href','disabled','media']});
        const attrs=(a,b)=>{
            for(const name of b.getAttributeNames()) if(!a.hasAttribute(name)) b.removeAttribute(name);
            for(const name of a.getAttributeNames()){
                if(/^on|^autofocus$|^autoplay$/i.test(name))continue;
                const v=a.getAttribute(name);
                if(b.getAttribute(name)!==v)b.setAttribute(name,v);
            }
        };
        const control = (a,b)=>{
            if(!b || !a.matches?.('textarea,input,select') || a.type==='file')return;
            if(a.value!==b.value)b.value=a.value;
            if('checked' in a)b.checked=a.checked;
        };
        const frames = new Map();
        const canvases = new Map();
        const frameAttrs = (a,b)=>{
            for(const key of ['class','style','width','height','hidden','title','id','frameborder']){
                if(a.hasAttribute(key))b.setAttribute(key,a.getAttribute(key));
                else b.removeAttribute(key);
            }
        };
        function copy(a,dest=doc){
            if(copies.has(a)){const existing=copies.get(a);if(a.nodeName==="CANVAS")canvases.set(a,existing);return existing;}
            let b;
            if(a.nodeType===3)b=dest.createTextNode(a.data);
            else if(a.nodeType!==1 || a.matches('script,object,embed,base,meta,template,link:not([rel="stylesheet"])'))return null;
            else if(a.matches('iframe')){
                if(dest!==doc || a.id.startsWith('TH-script--'))return null;
                b=doc.createElement('iframe');
                // Keep the blank mirror script-free. Never copy src, srcdoc or allow.
                b.setAttribute('sandbox','allow-same-origin');
                frameAttrs(a,b);
                frames.set(a,{b});
                copies.set(a,b);return b;
            }else{
                b=dest.importNode(a,false);
                if(a.matches('canvas'))canvases.set(a,b);
                for(const key of b.getAttributeNames()) if(/^on|^autofocus$|^autoplay$/i.test(key))b.removeAttribute(key);
                for(const child of a.childNodes){
                    const c=copy(child,dest);
                    if(c)b.append(c);
                }
                control(a,b);
            }
            source.set(b,a);copies.set(a,b);
            return b;
        }
        attrs(document.documentElement,doc.documentElement);
        const body=copy(document.body);
        doc.body.replaceWith(body);
        const chat=doc.getElementById('chat');
        let following=true;
        const bottom=()=>{if(following && chat)chat.scrollTop=chat.scrollHeight;};
        chat?.addEventListener('scroll',()=>{following=chat.scrollHeight-chat.scrollTop-chat.clientHeight<65;});
        const size=new win.ResizeObserver(bottom);
        if(chat)size.observe(chat);
        signal.addEventListener('abort',()=>size.disconnect());
        doc.addEventListener('load',bottom,true);
        win.requestAnimationFrame(bottom);
        const syncChanges=records=>{
            let touched=false;
            for(const r of records){
                const a=r.target,b=copies.get(a);
                if(a===document.documentElement){attrs(a,doc.documentElement);continue;}
                if(frames.has(a)){frameAttrs(a,b);continue;}
                if(!b || b.classList?.contains('kk-pip-original'))continue;
                if(r.type==='attributes' && a.tagName==='DIALOG' && r.attributeName==='open'){if(a.open&&!b.open)b.showModal();else if(!a.open&&b.open)b.close();}
                else if(r.type==='attributes')attrs(a,b);
                else if(r.type==='characterData')b.data=a.data;
                else {
                    for(const n of r.removedNodes){
                        const c=copies.get(n);
                        if(c?.parentNode===b)c.remove();
                    }
                    for(const n of r.addedNodes){
                        if(n.parentNode!==a)continue;
                        const c=copy(n,b.ownerDocument);
                        if(!c)continue;
                        let next=n.nextSibling;
                        while(next && copies.get(next)?.parentNode!==b)next=next.nextSibling;
                        b.insertBefore(c,next?copies.get(next):null);
                    }
                    if(a.tagName==='DIALOG' && a.open && !b.open)b.showModal();
                }
                control(a,b);
                if(chat?.contains(b))touched=true;
            }
            if(touched)bottom();
        };
        const options={subtree:true,childList:true,characterData:true,attributes:true};
        watch(document.documentElement,syncChanges,options);
        function bindControls(doc){
        for(const type of ['input','change']){
            if(doc===win.document)document.addEventListener(type,e=>control(e.target,copies.get(e.target)),{capture:true,signal});
            doc.addEventListener(type,e=>{
                const a=source.get(e.target);
                if(!a || !a.matches('input,textarea,select'))return;
                control(e.target,a);
                a.dispatchEvent(new Event(type,{bubbles:true}));
            },true);
        }
        doc.addEventListener('submit',e=>e.preventDefault(),true);
        doc.addEventListener('click',e=>{
            const a=source.get(e.target);
            if(!a || e.target.closest('.kk-pip-original'))return;
            if(a.matches('input[type=checkbox],input[type=radio]')){e.preventDefault();a.click();win.setTimeout(()=>control(a,e.target),0);return;}
            if(a.closest('input:not([type=button]):not([type=submit]),textarea,select,option,[contenteditable=true]'))return;
            if(a.closest('a,label,button,summary'))e.preventDefault();
            if(a.closest('#send_but'))following=true;
            if(typeof a.click==='function')a.click();
            else a.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window}));
        },true);
        }
        bindControls(doc);
        function syncEmbeds(){
            for(const [a,state] of frames){
                const {b}=state;
                if(!b.isConnected){
                    state.observer?.disconnect();
                    frames.delete(a);
                    copies.delete(a);
                    continue;
                }
                const out=b.contentDocument;
                if(!out)continue;
                let input;
                try{input=a.contentDocument;}catch{input=null;}
                const root=input?.documentElement;
                if(state.out===out && state.root===root)continue;
                state.observer?.disconnect();
                state.out=out;
                state.root=root;
                if(!root){
                    const back=out.createElement('button');
                    back.textContent='回到酒馆查看跨站内容 ↗';
                    back.onclick=()=>{window.focus();win.close();};
                    out.body?.replaceChildren(back);
                    continue;
                }
                if(!input.body){state.out=null;continue;}
                const html=copy(root,out);
                const base=out.createElement('base');
                base.href=/^https?:/.test(input.baseURI)?input.baseURI:document.baseURI;
                html.querySelector('head')?.prepend(base);
                out.documentElement.replaceWith(html);
                if(!state.bound || state.bound!==out){
                    bindControls(out);
                    state.bound=out;
                }
                state.observer=new MutationObserver(syncChanges);
                state.observer.observe(root,options);
            }
            for(const [a,b] of canvases){
                if(!b.isConnected){canvases.delete(a);continue;}
                if(a.width && a.height && b.getClientRects().length){
                    try{const ctx=b.getContext('2d');ctx?.clearRect(0,0,b.width,b.height);ctx?.drawImage(a,0,0);}catch{ /* detached canvas */ }
                }
            }
        }
        syncEmbeds();
        const embedTimer=win.setInterval(syncEmbeds,300);
        signal.addEventListener('abort',()=>{
            win.clearInterval(embedTimer);
            for(const state of frames.values())state.observer?.disconnect();
        });
        doc.addEventListener('keydown',e=>{
            if(e.target.id!=='send_textarea'||e.key!=='Enter'||e.shiftKey||e.isComposing||e.keyCode===229)return;
            e.preventDefault();
            const send=document.getElementById('send_but');
            if(!e.repeat && send?.getClientRects().length){following=true;send.click();}
        });
        // SillyTavern also clears the textarea via .val() without an input event.
        const timer=win.setInterval(()=>{
            const field=document.getElementById('send_textarea');
            if(field)control(field,copies.get(field));
        },160);
        signal.addEventListener('abort',()=>win.clearInterval(timer));
    }
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
    else init();
})();
