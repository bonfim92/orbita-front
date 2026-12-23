// Endereço da API.
const URL_API = "http://127.0.0.1:8000";

let selecionada = null;

// a última lista de salas que veio da API (cada sala com as suas cirurgias de hoje, na ordem da fila).
// Usada para saber se há alguém agendado antes de uma cirurgia (ver temAgendadaAntes).
let salasCarregadas = [];

function carregarSalas() {
    // 1. Pede a lista de salas à API para preencher os cards no HTML.
    fetch(`${URL_API}/salas`)
        .then(resposta => {
            if (!resposta.ok) {
                throw new Error(`A API respondeu com status ${resposta.status}`);
            }
            return resposta.json();
        })

        .then(salas => {
            salasCarregadas = salas;   // guarda para consultas depois (ex.: entrada fora da vez)
            salas.forEach(sala => {

                const card = document.querySelector(`.salas[data-sala="${sala.numero}"]`);

                if (!card) return;

                mostrarStatusSala(card, sala);   // a bolinha embaixo do número da sala

                const lista = card.querySelector(".sala-cirurgias");
                lista.innerHTML = "";

                // sala sem cirurgias hoje: mostra o aviso (a classe "vazia" centraliza ele no card)
                lista.classList.toggle("vazia", sala.cirurgias.length === 0);
                if (sala.cirurgias.length === 0) {
                    const aviso = document.createElement("li");
                    aviso.className = "cirurgia-vazia";
                    aviso.textContent = "Nenhuma cirurgia listada";
                    lista.appendChild(aviso);
                }

                sala.cirurgias.forEach(cirurgia => {

                        const item = document.createElement("li");
                        item.className = "cirurgia-card";

                        // o procedimento fica num <span> próprio para ter outra cor (ver .cirurgia-procedimento no CSS)
                        const procedimento = document.createElement("span");
                        procedimento.className = "cirurgia-procedimento";
                        procedimento.textContent = cirurgia.procedimento;
                        item.append(procedimento, ` - ${cirurgia.nome_paciente} - ${cirurgia.idade_paciente} anos`);

                        // o último evento, entre parênteses e menor: "(Início da cirurgia · 09:10)".
                        // Agendada (paciente ainda não entrou) não tem evento, então não mostra nada.
                        const ultima = ultimaEtapa(cirurgia);
                        if (ultima) {
                            const etapa = document.createElement("span");
                            etapa.className = "cirurgia-etapa";
                            etapa.textContent = `(${ultima.natureza} · ${hora(cirurgia[ultima.campo])})`;
                            item.append(etapa);
                        }

                        // estado no card: encerrada = riscada; em limpeza = listras amarelas; em sala = listras verdes (ver CSS)
                        if (cirurgia.horario_liberacao) {
                            item.classList.add("encerrada");
                            item.title = "Encerrada (sala liberada)";
                        } else if (cirurgia.horario_saida) {
                            item.classList.add("em-limpeza");      // paciente saiu; sala esperando a limpeza
                            item.title = "Sala em limpeza";
                        } else if (cirurgia.horario_entrada) {
                            item.classList.add("em-andamento");
                            item.title = "Paciente em sala";
                        }
                        if (cirurgia.id === selecionada) {
                            item.classList.add("selecionada");
                        }

                        // um clique: seleciona (só uma por vez no mapa inteiro)
                        item.addEventListener("click", () => {
                            document.querySelectorAll(".cirurgia-card.selecionada")
                                .forEach(card => card.classList.remove("selecionada"));
                            item.classList.add("selecionada");
                            selecionada = cirurgia.id;
                        });

                        // dois cliques: abre os detalhes
                        item.addEventListener("dblclick", () => mostrarDetalhes(cirurgia));
                        lista.appendChild(item);
                });
            });
        })

        .catch(erro => console.error("Não foi possível carregar as salas:", erro));
}

// A bolinha do status da sala. Olha a cirurgia aberta da sala (entrou e a sala ainda não foi liberada):
//   nenhuma aberta                         -> liberada   (verde, sem classe)
//   paciente já saiu                       -> limpeza    (amarelo)
//   paciente em sala, ainda sem incisão    -> anestesia  (rosa; o texto diz "Em sala" ou "Anestesia")
//   da incisão até a saída do paciente     -> cirurgia   (azul)
// O vermelho ("bloqueada") já existe no CSS, mas ainda não há como bloquear uma sala.
function mostrarStatusSala(card, sala) {
    const aberta = sala.cirurgias.find(c => c.horario_entrada && !c.horario_liberacao);

    let classe = "";
    let texto = "Liberada";
    if (aberta && aberta.horario_saida) {
        classe = "em-limpeza";
        texto = "Limpeza";
    } else if (aberta && !aberta.horario_inicio) {
        classe = "em-anestesia";
        texto = aberta.horario_anestesia ? "Anestesia" : "Em sala";
    } else if (aberta) {
        classe = "em-cirurgia";
        texto = "Em cirurgia";
    }

    card.querySelector(".sala-status").className = `sala-status ${classe}`;   // troca a classe inteira (tira a cor anterior)
    card.querySelector(".sala-status-valor").textContent = texto;            // "Status: Em cirurgia"
}

function hojeISO() {
    const hoje = new Date();
    const mes = String(hoje.getMonth() + 1).padStart(2, "0");  // getMonth() começa em 0 (janeiro)
    const dia = String(hoje.getDate()).padStart(2, "0");
    return `${hoje.getFullYear()}-${mes}-${dia}`;
}

function textoDoErro(status, dados) {
    // 422: o Pydantic recusou algum campo; dados.detail é uma lista, um item por campo.
    if (status === 422 && Array.isArray(dados.detail)) {
        const nomes = dados.detail.map(erro => erro.loc[erro.loc.length - 1]);
        return `Confira os campos: ${nomes.join(", ")}.`;
    }
    // 404 (sala não existe): o app.py manda o motivo em dados.detail.
    return dados.detail || `A API respondeu com status ${status}.`;
}

// ===== Detalhes da cirurgia (dois cliques no card) =====
// Recebe o objeto "cirurgia" que veio da API (o mesmo usado para desenhar o card),
// preenche o dialog "dialogo-detalhes" e abre ele por cima da página.
function mostrarDetalhes(cirurgia) {
    cirurgiaDetalhes = cirurgia;   // guarda qual cirurgia está aberta (os botões da barra usam)

    // a API manda a data como "2026-12-23"; na tela fica "23/12/2026"
    const dataBR = cirurgia.data.split("-").reverse().join("/");

    // texto corrido
    document.getElementById("detalhes-sala").textContent = cirurgia.sala_numero;
    document.getElementById("detalhes-procedimento").textContent = cirurgia.procedimento;
    document.getElementById("detalhes-paciente").textContent =
        `${cirurgia.nome_paciente} · ${cirurgia.idade_paciente} anos · ${dataBR}`;

    // os 4 ícones: "ativo" = colorido (sim), sem a classe = cinza (não)
    function marcarRequisito(id, nome, valor) {
        const icone = document.getElementById(id);
        const dica = `${nome}: ${valor ? "SIM" : "NÃO"}`;    // ex.: "Requer anestesista: SIM"
        icone.classList.toggle("ativo", valor);              // põe a classe se valor for true, tira se for false
        icone.dataset.dica = dica;                           // vira o atributo data-dica (o CSS mostra no hover)
        icone.setAttribute("aria-label", dica);              // o leitor de tela lê o mesmo texto
    }
    marcarRequisito("req-anestesia", "Requer anestesista", cirurgia.anestesia);
    marcarRequisito("req-sangue", "Reserva de hemoderivados", cirurgia.reserva_hemoderivados);
    marcarRequisito("req-uti", "Vaga de UTI / UPO", cirurgia.reserva_uti);
    marcarRequisito("req-raiox", "Requer radiologia", cirurgia.requer_radiologia);

    // campos de texto (null vira "Nenhum"/"Nenhuma")
    document.getElementById("detalhes-material").textContent = cirurgia.material_especifico || "Nenhum";
    document.getElementById("detalhes-observacoes").textContent = cirurgia.observacoes || "Nenhuma";

    mostrarAndamento(cirurgia);

    document.getElementById("dialogo-detalhes").showModal();   // abre por cima da página (Esc fecha)
}

// ===== Barra de andamento (5 etapas) =====

// a cirurgia aberta na janela de detalhes (preenchida em mostrarDetalhes)
let cirurgiaDetalhes = null;

// as etapas do ciclo, na ordem: o evento que a API recebe e o horário que ele preenche
const ETAPAS = [
    { natureza: "Paciente em sala",      campo: "horario_entrada" },
    { natureza: "Indução anestésica",    campo: "horario_anestesia" },
    { natureza: "Início da cirurgia",    campo: "horario_inicio" },
    { natureza: "Fim da cirurgia",       campo: "horario_fim" },
    { natureza: "Paciente saiu de sala", campo: "horario_saida" },
    { natureza: "Limpeza solicitada",    campo: "horario_limpeza" },
    { natureza: "Sala liberada",         campo: "horario_liberacao" },
];

// a próxima etapa = a primeira cujo horário ainda está vazio.
// Cirurgia sem anestesista (anestesia = false) pula a indução.
// Depois que o paciente sai, indução / início / fim que não aconteceram ficam para trás
// (ex.: cirurgia suspensa): a próxima passa a ser a limpeza.
// Devolve undefined quando todas já aconteceram (sala liberada).
function proximaEtapa(cirurgia) {
    return ETAPAS.find(etapa => {
        if (etapa.campo === "horario_anestesia" && !cirurgia.anestesia) return false;
        if (cirurgia.horario_saida && ETAPAS.indexOf(etapa) < 4) return false;   // antes da saída
        return !cirurgia[etapa.campo];
    });
}

// O último evento registrado: a etapa mais avançada que já tem horário.
// filter() fica só com as etapas que já aconteceram; pop() pega a última delas.
// Devolve undefined quando o paciente ainda não entrou.
function ultimaEtapa(cirurgia) {
    return ETAPAS.filter(etapa => cirurgia[etapa.campo]).pop();
}

// Desenha a barra a partir dos horários que a API manda.
function mostrarAndamento(cirurgia) {
    const ultima = ultimaEtapa(cirurgia);
    const feitas = ETAPAS.indexOf(ultima) + 1;   // quantas etapas ficaram para trás (0 se nenhuma)

    const etapa = document.getElementById("andamento-etapa");
    etapa.textContent = ultima ? `${ultima.natureza} · ${hora(cirurgia[ultima.campo])}` : "Aguardando paciente";
    etapa.classList.toggle("em-curso", feitas > 0);       // texto verde quando já começou

    const itens = document.querySelectorAll("#andamento-etapas li");
    itens.forEach((li, i) => {
        li.classList.toggle("feita", i < feitas);                                // concluídas: barra verde
        li.classList.toggle("atual", i === feitas - 1 && feitas < ETAPAS.length); // a mais recente pulsa

        // o balão de cada etapa: o horário dela, ou por que ainda não tem
        const natureza = ETAPAS[i].natureza;
        const campo = ETAPAS[i].campo;
        if (cirurgia[campo]) {
            li.dataset.dica = `${natureza} · ${hora(cirurgia[campo])}`;
        } else if (campo === "horario_anestesia" && !cirurgia.anestesia) {
            li.dataset.dica = `${natureza}: não se aplica (sem anestesista)`;
        } else if (i < feitas) {
            li.dataset.dica = `${natureza}: não registrada`;      // ficou para trás sem horário (ex.: suspensa)
        } else {
            li.dataset.dica = `${natureza}: ainda não aconteceu`;
        }
        li.setAttribute("aria-label", li.dataset.dica);         // leitores de tela leem o mesmo texto
    });

    // os botões: "Paciente em sala" por cima da barra, ou "Avançar" com o nome da próxima etapa
    const andamento = document.getElementById("andamento");
    const proxima = proximaEtapa(cirurgia);
    andamento.classList.toggle("aguardando", !cirurgia.horario_entrada);  // mostra o botão de entrada
    andamento.classList.toggle("encerrado", !proxima);                    // esconde o "Avançar"
    if (proxima) {
        document.getElementById("btn-avancar").textContent = `Avançar: ${proxima.natureza} →`;
    }
    document.getElementById("andamento-mensagem").textContent = "";
}

// Registra a próxima etapa da cirurgia aberta. Quem marca a hora é a API (datetime.now()),
// no momento em que o pedido chega; a resposta traz o horário gravado.
function registrarEvento(botao) {
    const etapa = proximaEtapa(cirurgiaDetalhes);
    if (!etapa) return;

    // entrada fora da vez: há um paciente agendado antes deste na fila da sala.
    // Não é proibido (a API aceita), mas pergunta antes; só registra se clicarem em "Continuar".
    if (etapa.natureza === "Paciente em sala" && temAgendadaAntes(cirurgiaDetalhes)) {
        avisar("Existe um paciente agendado nesta sala no horário anterior. Deseja continuar?",
               "Continuar",
               () => enviarEvento(botao, etapa));
        return;
    }

    enviarEvento(botao, etapa);
}

// A lista de cada sala já vem da API na ordem da fila: encerradas, a atual, as agendadas.
// Então "há alguém agendado antes desta?" = a primeira agendada da sala não é ela.
function temAgendadaAntes(cirurgia) {
    const sala = salasCarregadas.find(s => s.numero === cirurgia.sala_numero);
    if (!sala) return false;
    const primeiraAgendada = sala.cirurgias.find(c => !c.horario_entrada);
    return primeiraAgendada !== undefined && primeiraAgendada.id !== cirurgia.id;
}

// Envia o evento para a API e atualiza a tela com a resposta.
function enviarEvento(botao, etapa) {
    botao.disabled = true;   // evita registrar duas vezes com um clique duplo

    fetch(`${URL_API}/cirurgias/${cirurgiaDetalhes.id}/eventos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ natureza: etapa.natureza }),
    })
        .then(resposta => resposta.json().then(dados => {
            if (!resposta.ok) {
                // 409: a API recusou (ex.: outra cirurgia já está em andamento nesta sala)
                document.getElementById("andamento-mensagem").textContent = dados.detail;
                return;
            }
            cirurgiaDetalhes[etapa.campo] = dados.horario;   // atualiza a cirurgia com o horário gravado
            mostrarAndamento(cirurgiaDetalhes);              // redesenha a barra e os botões
            carregarSalas();                                 // e o mapa (listras / riscado no card)
        }))
        .catch(erro => {
            console.error("Não foi possível registrar o evento:", erro);
            document.getElementById("andamento-mensagem").textContent = "Não foi possível falar com a API.";
        })
        .finally(() => { botao.disabled = false; });   // .finally roda no fim, deu certo ou não
}

// "2026-12-23T07:30:00" -> "07:30"
function hora(dataHora) {
    return dataHora.slice(11, 16);
}

function moverCirurgia(id, direcao) {
    fetch(`${URL_API}/cirurgias/${id}/${direcao}`, { method: "PUT" })
        .then(resposta => {
            // se já for a primeira (ou a última), a API responde 200 sem mudar nada
            if (resposta.ok) {
                carregarSalas();   // redesenha os cards com a ordem nova
                return;
            }
            // 409: a API recusou porque o paciente já entrou em sala (nesta ou na vizinha).
            // O motivo vem em dados.detail; mostramos ele num aviso.
            return resposta.json().then(dados => avisar(dados.detail));
        })
        .catch(erro => console.error("Não foi possível mudar a ordem:", erro));
}

function removerCirurgia(id) {
    // pergunta antes de apagar: o DELETE só é enviado se a pessoa clicar em "Remover"
    avisar("Remover a cirurgia selecionada?", "Remover", () => {
        fetch(`${URL_API}/cirurgias/${id}`, { method: "DELETE" })
            .then(resposta => {
                if (resposta.ok) {
                    selecionada = null;   // ela não existe mais
                    carregarSalas();
                    return;
                }
                // 409: o paciente já entrou em sala; o motivo vem em dados.detail
                return resposta.json().then(dados => avisar(dados.detail));
            })
            .catch(erro => {
                console.error("Não foi possível remover a cirurgia:", erro);
                avisar("Não foi possível falar com a API. Ela está rodando?");
            });
    });
}

// ===== Janela de aviso / confirmação =====
// Substitui o alert() e o confirm() do navegador. Alguns navegadores (como o painel
// de navegador do app Claude) não mostram essas janelas: o confirm() responde
// "Cancelar" sozinho, e a lixeira parecia não fazer nada.
//   avisar("texto")                      -> só informa (botão OK)
//   avisar("texto", "Remover", funcao)   -> pergunta; a função só roda se clicar em "Remover"
let acaoDoAviso = null;   // o que fazer quando clicarem no botão principal

function avisar(texto, rotulo, acao) {
    document.getElementById("aviso-texto").textContent = texto;

    const ok = document.getElementById("aviso-ok");
    ok.textContent = rotulo || "OK";
    ok.classList.toggle("botao-perigo", Boolean(acao));                  // "Remover" fica vermelho
    document.getElementById("aviso-cancelar").hidden = !acao;            // "Cancelar" só quando é pergunta

    acaoDoAviso = acao || null;
    document.getElementById("dialogo-aviso").showModal();
}
// ===== Inicialização (Dia de hoje + carrega card das salas) =====

document.getElementById("mapa-data").textContent = new Date().toLocaleDateString("pt-BR");
carregarSalas();    


// ===== Formulário de nova cirurgia =====

const dialogo = document.getElementById("dialogo-cirurgia");
const formulario = document.getElementById("form-cirurgia");
const mensagem = document.getElementById("form-mensagem");

const campos = formulario.elements;

document.querySelectorAll(".add").forEach(botao => {
    botao.addEventListener("click", () => {
        const numero = botao.closest(".salas").dataset.sala;

        formulario.reset();                      // limpa o que foi digitado da última vez
        campos.sala_numero.value = numero;       // campo escondido
        campos.data.value = hojeISO();       // sugere o dia de hoje
        document.getElementById("form-sala-numero").textContent = numero;
        mensagem.textContent = "";

        dialogo.showModal();                     // abre por cima da página (a tecla Esc fecha)
    });
});

document.getElementById("form-cancelar").addEventListener("click", () => dialogo.close());

// botões da barra de andamento: os dois registram a próxima etapa
document.getElementById("btn-entrada").addEventListener("click", evento => registrarEvento(evento.currentTarget));
document.getElementById("btn-avancar").addEventListener("click", evento => registrarEvento(evento.currentTarget));

// botões da janela de aviso: fecham a janela; o principal ainda executa a ação (se houver)
document.getElementById("aviso-cancelar").addEventListener("click", () => {
    document.getElementById("dialogo-aviso").close();
});
document.getElementById("aviso-ok").addEventListener("click", () => {
    document.getElementById("dialogo-aviso").close();
    if (acaoDoAviso) acaoDoAviso();
});

// botão "Fechar" da janela de detalhes
document.getElementById("detalhes-fechar").addEventListener("click", () => {
    document.getElementById("dialogo-detalhes").close();
});

formulario.addEventListener("submit", evento => {

    evento.preventDefault();

    const numero = campos.sala_numero.value;

    const cirurgia = {
        data: campos.data.value,
        nome_paciente: campos.nome_paciente.value.trim(),
        idade_paciente: Number(campos.idade_paciente.value),
        procedimento: campos.procedimento.value.trim(),
        anestesia: campos.anestesia.checked,
        reserva_hemoderivados: campos.reserva_hemoderivados.checked,
        reserva_uti: campos.reserva_uti.checked,
        requer_radiologia: campos.requer_radiologia.checked,
        material_especifico: campos.material_especifico.value.trim() || null,
        observacoes: campos.observacoes.value.trim() || null,
    };

    fetch(`${URL_API}/salas/${numero}/cirurgias`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cirurgia),
    })

        .then(resposta => resposta.json()
        .then(dados => ({ resposta, dados })))
        .then(({ resposta, dados }) => {
            if (!resposta.ok) {
                mensagem.textContent = textoDoErro(resposta.status, dados);
                return;
            }
            dialogo.close();
            carregarSalas();
        })

        .catch(erro => {
            console.error("Não foi possível salvar a cirurgia:", erro);
            mensagem.textContent = "Não foi possível falar com a API. Ela está rodando?";
        });
});

// ===== Mudança de ordem de cirurgias =====
document.querySelectorAll(".mover-subir").forEach(botao => {
    botao.addEventListener("click", () => {
        if (selecionada) moverCirurgia(selecionada, "subir");
    });
});

document.querySelectorAll(".mover-descer").forEach(botao => {
    botao.addEventListener("click", () => {
        if (selecionada) moverCirurgia(selecionada, "descer");
    });
});

// ===== Remoção de cirurgia (lixeira) =====
document.querySelectorAll(".remover").forEach(botao => {
    botao.addEventListener("click", () => {
        if (selecionada) removerCirurgia(selecionada);
    });
});

// ===== Equipe da sala (funcionalidade futura) =====
// Por enquanto o dialog só mostra as funções; quando a API tiver a equipe, é aqui que ela será buscada.
const dialogoEquipe = document.getElementById("dialogo-equipe");

document.querySelectorAll(".sala-equipe").forEach(botao => {
    botao.addEventListener("click", () => {
        document.getElementById("equipe-sala").textContent = botao.closest(".salas").dataset.sala;
        dialogoEquipe.showModal();
    });
});

document.getElementById("equipe-fechar").addEventListener("click", () => dialogoEquipe.close());

// ===== Tema claro / escuro (botão sol/lua no topo) =====
const botaoTema = document.getElementById("btn-tema");

botaoTema.addEventListener("click", () => {
    const html = document.documentElement;              // a tag <html>
    const estavaClaro = html.dataset.tema === "claro";  // lê o atributo data-tema

    html.dataset.tema = estavaClaro ? "escuro" : "claro";   // o style.css troca as cores por este atributo
    botaoTema.setAttribute("aria-label", estavaClaro ? "Ativar modo claro" : "Ativar modo escuro");
});