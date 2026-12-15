/* Site-wide motion for Cold Tab. Each effect only runs if its elements exist on the
   page, and everything except the card spotlight is skipped for reduced motion. */
(function(){
  var mm=window.matchMedia;
  var reduce=!!(mm&&mm('(prefers-reduced-motion: reduce)').matches);
  var canHover=!!(mm&&mm('(hover: hover)').matches);
  var hasIO='IntersectionObserver' in window;
  var root=document.documentElement;
  var onScroll=[];                       /* per-frame scroll work, batched below */

  function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
  function revealOnView(els,threshold,before){
    if(!hasIO){els.forEach(function(el){if(before) before(el);el.classList.add('in');});return;}
    var io=new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        if(!e.isIntersecting) return;
        io.unobserve(e.target);
        if(before) before(e.target);
        e.target.classList.add('in');
      });
    },{threshold:threshold});
    els.forEach(function(el){io.observe(el);});
  }

  /* #1 Headline line reveal: wrap each word in a mask, then stagger by visual line. */
  if(!reduce){
    var heads=[].slice.call(document.querySelectorAll('.hero h1, .sec-head h2, .head-split h2, .track-intro h2, .cta-final h2, .final h2'));
    heads.forEach(function(h){
      (function walk(node){
        [].slice.call(node.childNodes).forEach(function(c){
          if(c.nodeType===3){
            var frag=document.createDocumentFragment();
            c.textContent.split(/(\s+)/).forEach(function(p){
              if(!p) return;
              if(/^\s+$/.test(p)){frag.appendChild(document.createTextNode(p));return;}
              var w=document.createElement('span'), wi=document.createElement('span');
              w.className='w';wi.className='wi';wi.textContent=p;
              w.appendChild(wi);frag.appendChild(w);
            });
            node.replaceChild(frag,c);
          }else if(c.nodeType===1&&c.tagName!=='BR'){walk(c);}
        });
      })(h);
      h.classList.add('split-line');
    });
    revealOnView(heads,.3,function(h){
      var tops=[];
      var words=[].slice.call(h.querySelectorAll('.w'));
      words.forEach(function(w){if(tops.indexOf(w.offsetTop)<0) tops.push(w.offsetTop);});
      tops.sort(function(a,b){return a-b;});
      words.forEach(function(w){w.firstChild.style.setProperty('--d',(tops.indexOf(w.offsetTop)*.1)+'s');});
    });
  }

  /* #7 Image unmask: tour screens and step figures open from an inner edge. */
  if(!reduce){
    var masks=[].slice.call(document.querySelectorAll('.tour-stage, .step-panels'));
    masks.forEach(function(el){el.classList.add('unmask');});
    revealOnView(masks,.2);
  }

  /* #10 Marquee: duplicate the "built with" list once and scroll it endlessly. */
  var stack=document.querySelector('.stack-line');
  if(stack&&!reduce){
    var track=document.createElement('div');
    track.className='marquee-track';
    var items=[].slice.call(stack.children);
    items.forEach(function(s){track.appendChild(s);});
    items.forEach(function(s){var c=s.cloneNode(true);c.setAttribute('aria-hidden','true');track.appendChild(c);});
    stack.appendChild(track);
    stack.classList.add('marquee');
  }

  /* #6 Card spotlight: follows the cursor on mouse devices. */
  if(canHover){
    [].forEach.call(document.querySelectorAll('.f-card, .needs .card, .where .card'),function(card){
      card.classList.add('spot');
      card.addEventListener('pointermove',function(e){
        var r=card.getBoundingClientRect();
        card.style.setProperty('--mx',(e.clientX-r.left)+'px');
        card.style.setProperty('--my',(e.clientY-r.top)+'px');
      });
    });
  }

  /* #9 Nav: hide while scrolling down past the hero, show on any scroll up. */
  var nav=document.querySelector('nav');
  if(nav&&!reduce){
    var lastY=window.scrollY, navHidden=false;
    nav.addEventListener('focusin',function(){navHidden=false;nav.classList.remove('nav-hidden');});
    onScroll.push(function(){
      var y=window.scrollY, dy=y-lastY;
      if(Math.abs(dy)<6) return;
      lastY=y;
      var hide=dy>0&&y>160&&!nav.contains(document.activeElement);
      if(hide!==navHidden){navHidden=hide;nav.classList.toggle('nav-hidden',hide);}
    });
  }

  /* #3 Running-tab bar: segments fill with scroll; the budget line lights when crossed. */
  var bar=document.querySelector('.bar');
  if(bar&&!reduce){
    var segs=[].slice.call(bar.querySelectorAll('.seg')), start=0;
    var spans=segs.map(function(s){var w=parseFloat(s.style.width)||0, o={el:s,a:start,w:w};start+=w;return o;});
    var line=bar.querySelector('.budget-line');
    var budgetAt=line?parseFloat(line.style.left)||100:100;
    bar.classList.add('scrub');
    onScroll.push(function(){
      if(!bar.offsetParent) return;                 /* hidden behind the other toggle */
      var r=bar.getBoundingClientRect(), vh=window.innerHeight;
      var p=clamp((vh*.88-r.top)/(vh*.46),0,1)*100;  /* 0 at 88% down the screen, full at 42% */
      spans.forEach(function(s){
        var local=clamp((p-s.a)/s.w,0,1);
        s.el.style.clipPath='inset(0 '+((1-local)*100).toFixed(2)+'% 0 0)';
      });
      bar.classList.toggle('crossed',p>=budgetAt);
    });
    [].forEach.call(document.querySelectorAll('.idea-toggle button'),function(b){b.addEventListener('click',request);});
  }

  /* #11 Page colour: cream drifts to sand as the dark idea panel nears the centre. */
  var panel=document.querySelector('.idea-panel');
  if(panel&&!reduce){
    var from=[246,240,233], to=[240,232,221];
    onScroll.push(function(){
      var r=panel.getBoundingClientRect(), vh=window.innerHeight;
      var t=1-clamp(Math.abs(r.top+r.height/2-vh/2)/(vh*.95),0,1);
      t=t*t*(3-2*t);                                /* smoothstep */
      var c=from.map(function(f,i){return Math.round(f+(to[i]-f)*t);});
      root.style.setProperty('--page','rgb('+c.join(',')+')');
    });
  }

  /* One rAF-batched scroll loop for the scroll-driven effects. */
  var queued=false;
  function frame(){queued=false;onScroll.forEach(function(fn){fn();});}
  function request(){if(!queued){queued=true;requestAnimationFrame(frame);}}
  if(onScroll.length){
    window.addEventListener('scroll',request,{passive:true});
    window.addEventListener('resize',request);
    frame();
  }
})();
