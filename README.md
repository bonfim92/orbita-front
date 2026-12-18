# Órbita: front-end

Front-end do Órbita, um painel com o **mapa cirúrgico do dia**. Cada sala mostra a fila de cirurgias de hoje, e a equipe pode agendar, reordenar, ver os detalhes e remover cirurgias.

Feito em HTML, CSS, JavaScript e Bootstrap (via CDN).

## Antes de começar

Este front precisa da API do Órbita rodando em `http://127.0.0.1:8000`. Ela está no repositório [orbita-api](https://github.com/bonfim92/orbita-api).

## Como rodar

Com a API rodando, abra um terminal na pasta raiz deste repositório:

```terminal
python -m http.server 5500
```

Depois abra [http://localhost:5500](http://localhost:5500) no navegador.

## Como usar

- **"+"**: agenda uma cirurgia na sala. Abre um formulário, e a cirurgia vai para o fim da fila do dia.
- **Um clique** numa cirurgia: seleciona a cirurgia.
- **▲ / ▼**: sobe ou desce a cirurgia selecionada na fila.
- **Lixeira**: remove a cirurgia selecionada (pede confirmação antes).
- **Dois cliques** numa cirurgia: mostra os detalhes.
