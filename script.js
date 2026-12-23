// Endereço da API.
const URL_API = "http://127.0.0.1:8000";

let selecionada = null;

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
            salas.forEach(sala => {

                const card = document.querySelector(`.salas[data-sala="${sala.numero}"]`);

                if (!card) return;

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

function moverCirurgia(id, direcao) {
    fetch(`${URL_API}/cirurgias/${id}/${direcao}`, { method: "PUT" })
        .then(resposta => {
            // se já for a primeira (ou a última), a API responde 200 sem mudar nada
            if (resposta.ok) {
                carregarSalas();   // redesenha os cards com a ordem nova
            }
        })
        .catch(erro => console.error("Não foi possível mudar a ordem:", erro));
}

function removerCirurgia(id) {
    if (!confirm("Remover a cirurgia selecionada?")) return;   // pergunta antes de apagar
    fetch(`${URL_API}/cirurgias/${id}`, { method: "DELETE" })
        .then(resposta => {
            if (resposta.ok) {
                selecionada = null;   // ela não existe mais
                carregarSalas();
            }
        })
        .catch(erro => console.error("Não foi possível remover a cirurgia:", erro));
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

// ===== Tema claro / escuro (botão sol/lua no topo) =====
const botaoTema = document.getElementById("btn-tema");

botaoTema.addEventListener("click", () => {
    const html = document.documentElement;              // a tag <html>
    const estavaClaro = html.dataset.tema === "claro";  // lê o atributo data-tema

    html.dataset.tema = estavaClaro ? "escuro" : "claro";   // o style.css troca as cores por este atributo
    botaoTema.setAttribute("aria-label", estavaClaro ? "Ativar modo claro" : "Ativar modo escuro");
});