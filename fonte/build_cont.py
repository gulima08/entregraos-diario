src=open('/home/claude/src/pendencias.html').read()
a=src.index('<!--LIBS-->'); b=src.index('<!--/LIBS-->')+len('<!--/LIBS-->')
emb=''
for f in ['pizzip.min.js','docxtemplater.js','exceljs.min.js']:
    code=open('/home/claude/src/libs/'+f).read().replace('</script','<\\/script')
    emb+='<script>'+code+'</script>\n'
src=src[:a]+emb+src[b:]
open('/home/claude/build/EntreGraos_Diario.html','w').write(src)
print(len(src))
